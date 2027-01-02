import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError, withErrorHandler } from "@/lib/api/error-handler";
import {
  BillingConfigError,
  getBillingOrigin,
  getStripeSecretKey,
} from "@/lib/billing/config";
import { getStripe } from "@/lib/billing/stripe";
import {
  CHECKOUT_DISABLED_MESSAGE,
  isCheckoutEnabled,
} from "@/lib/billing/checkout-flag";
import { getStripePriceId, isPlanId } from "@/lib/billing/plans";
import { hasBlockingPaidSubscription } from "@/lib/billing/entitlement";
import {
  attachPendingCheckoutSession,
  claimPendingCheckout,
} from "@/lib/billing/pending-checkout";
import { unixToDate } from "@/lib/billing/sync";
import { billingLogContext } from "@/lib/billing/log";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  plan: z.string(),
});

async function checkoutHandler(req: Request): Promise<NextResponse> {
  if (!isCheckoutEnabled()) {
    return NextResponse.json(
      { error: CHECKOUT_DISABLED_MESSAGE, code: "CHECKOUT_DISABLED" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    getStripeSecretKey();
  } catch (err) {
    const code =
      err instanceof BillingConfigError ? err.code : "BILLING_NOT_CONFIGURED";
    throw new ApiError(503, "Billing is not configured", code);
  }

  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    throw new ApiError(401, "Sign in required", "UNAUTHENTICATED");
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !isPlanId(parsed.data.plan)) {
    throw new ApiError(400, "Invalid plan", "INVALID_PLAN");
  }

  const plan = parsed.data.plan;
  const priceId = getStripePriceId(plan);
  if (!priceId) {
    throw new ApiError(
      503,
      "Plan price is not configured",
      "PRICE_ID_MISSING",
      { planEnv: `STRIPE_PRICE_${plan.toUpperCase()}` },
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      stripeCustomerId: true,
      subscriptionStatus: true,
      subscriptionEnd: true,
    },
  });
  if (!user) {
    throw new ApiError(401, "Sign in required", "UNAUTHENTICATED");
  }

  if (
    hasBlockingPaidSubscription({
      subscriptionStatus: user.subscriptionStatus,
      subscriptionEnd: user.subscriptionEnd,
    })
  ) {
    throw new ApiError(
      409,
      "A subscription already exists. Manage it from billing.",
      "SUBSCRIPTION_ACTIVE",
    );
  }

  const origin = getBillingOrigin();
  const stripe = getStripe();
  const pending = await claimPendingCheckout(user.id, plan);

  let checkout;
  try {
    checkout = await stripe.checkout.sessions.create(
      {
        mode: "subscription",
        client_reference_id: user.id,
        customer: user.stripeCustomerId ?? undefined,
        customer_email: user.stripeCustomerId ? undefined : user.email,
        line_items: [{ price: priceId, quantity: 1 }],
        success_url: `${origin}/account/billing?checkout=success`,
        cancel_url: `${origin}/pricing?checkout=canceled`,
        metadata: { userId: user.id, plan },
        subscription_data: {
          metadata: { userId: user.id, plan },
        },
        allow_promotion_codes: true,
      },
      { idempotencyKey: pending.idempotencyKey },
    );
  } catch (err) {
    if (isStripeIdempotencyError(err)) {
      logger.warn(
        billingLogContext({ code: "CHECKOUT_IDEMPOTENCY_CONFLICT" }),
        "checkout idempotency conflict",
      );
      throw new ApiError(
        409,
        "Checkout could not be started. Please try again later.",
        "CHECKOUT_IN_PROGRESS",
      );
    }
    throw err;
  }

  if (!checkout.url) {
    throw new ApiError(502, "Checkout session missing URL", "CHECKOUT_NO_URL");
  }

  await attachPendingCheckoutSession(
    pending.id,
    checkout.id,
    unixToDate(
      typeof checkout.expires_at === "number" ? checkout.expires_at : null,
    ),
  );
  return NextResponse.json({ url: checkout.url, id: checkout.id });
}

function isStripeIdempotencyError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const typed = err as { type?: string; rawType?: string };
  return (
    typed.type === "idempotency_error" || typed.rawType === "idempotency_error"
  );
}

export const POST = withErrorHandler(checkoutHandler);
