import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { withErrorHandler, ApiError } from "@/lib/api/error-handler";
import { BillingConfigError } from "@/lib/billing/errors";
import { getBillingOrigin } from "@/lib/billing/origin";
import { getStripeClient } from "@/lib/billing/stripe-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function portalHandler(): Promise<NextResponse> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new ApiError(401, "Sign in required", "UNAUTHENTICATED");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, stripeCustomerId: true },
  });
  if (!user) {
    throw new ApiError(401, "Sign in required", "UNAUTHENTICATED");
  }
  if (!user.stripeCustomerId) {
    throw new ApiError(
      409,
      "No billing account yet. Subscribe first.",
      "BILLING_CONFLICT",
    );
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

  const portal = await stripe.billingPortal.sessions.create({
    customer: user.stripeCustomerId,
    return_url: `${origin}/account/billing`,
  });

  if (!portal.url) {
    throw new ApiError(
      502,
      "Portal session missing URL",
      "BILLING_UNAVAILABLE",
    );
  }

  return NextResponse.json({ url: portal.url });
}

export const POST = withErrorHandler(portalHandler);
