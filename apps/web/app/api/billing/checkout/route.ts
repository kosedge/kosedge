import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { withErrorHandler, ApiError } from "@/lib/api/error-handler";
import { BillingConfigError } from "@/lib/billing/errors";
import { getBillingOrigin } from "@/lib/billing/origin";
import { isPlanKey } from "@/lib/billing/plan-types";
import { getConfiguredPlan } from "@/lib/billing/plans";
import { getStripeClient } from "@/lib/billing/stripe-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  plan: z.string().min(1),
});

async function checkoutHandler(req: Request): Promise<NextResponse> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new ApiError(401, "Sign in required", "UNAUTHENTICATED");
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new ApiError(400, "Invalid JSON", "VALIDATION_ERROR");
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success || !isPlanKey(parsed.data.plan)) {
    throw new ApiError(400, "Unknown plan", "VALIDATION_ERROR");
  }

  const plan = getConfiguredPlan(parsed.data.plan);
  if (!plan?.stripePriceId) {
    throw new ApiError(
      503,
      "This plan is not configured",
      "BILLING_NOT_CONFIGURED",
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      stripeCustomerId: true,
    },
  });
  if (!user) {
    throw new ApiError(401, "Sign in required", "UNAUTHENTICATED");
  }

  let origin: string;
  let stripe;
  try {
    origin = getBillingOrigin();
    stripe = getStripeClient();
  } catch (err) {
    if (err instanceof BillingConfigError) {
      throw new ApiError(503, err.message, err.code);
    }
    throw err;
  }

  const checkout = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: plan.stripePriceId, quantity: 1 }],
    success_url: `${origin}/account/billing?checkout=success`,
    cancel_url: `${origin}/pricing?checkout=canceled`,
    client_reference_id: user.id,
    metadata: { userId: user.id, plan: plan.key },
    subscription_data: {
      metadata: { userId: user.id, plan: plan.key },
    },
    ...(user.stripeCustomerId
      ? { customer: user.stripeCustomerId }
      : user.email
        ? { customer_email: user.email }
        : {}),
    allow_promotion_codes: true,
  });

  if (!checkout.url) {
    throw new ApiError(
      502,
      "Checkout session missing URL",
      "BILLING_UNAVAILABLE",
    );
  }

  return NextResponse.json({ url: checkout.url });
}

export const POST = withErrorHandler(checkoutHandler);
