import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ApiError, withErrorHandler } from "@/lib/api/error-handler";
import {
  BillingConfigError,
  getBillingOrigin,
  getStripeSecretKey,
} from "@/lib/billing/config";
import { getStripe } from "@/lib/billing/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function portalHandler(): Promise<NextResponse> {
  try {
    getStripeSecretKey();
  } catch (err) {
    const code =
      err instanceof BillingConfigError ? err.code : "BILLING_NOT_CONFIGURED";
    throw new ApiError(503, "Billing is not configured", code);
  }

  const session = await auth();
  if (!session?.user?.id) {
    throw new ApiError(401, "Sign in required", "UNAUTHENTICATED");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { stripeCustomerId: true },
  });
  if (!user?.stripeCustomerId) {
    throw new ApiError(
      400,
      "No billing customer on file. Subscribe first.",
      "CUSTOMER_MISSING",
    );
  }

  const stripe = getStripe();
  const origin = getBillingOrigin();
  const portal = await stripe.billingPortal.sessions.create({
    customer: user.stripeCustomerId,
    return_url: `${origin}/account/billing`,
  });

  if (!portal.url) {
    throw new ApiError(502, "Portal session missing URL", "PORTAL_NO_URL");
  }

  return NextResponse.json({ url: portal.url });
}

export const POST = withErrorHandler(portalHandler);
