import { NextResponse } from "next/server";
import type Stripe from "stripe";
import {
  BillingConfigError,
  StripeWebhookSignatureError,
} from "@/lib/billing/errors";
import { verifyStripeWebhookEvent } from "@/lib/billing/stripe-client";
import { processStripeEvent } from "@/lib/billing/webhook";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  const signature = request.headers.get("stripe-signature");
  const payload = await request.text();

  let event: Stripe.Event;
  try {
    event = verifyStripeWebhookEvent(payload, signature);
  } catch (err) {
    if (err instanceof BillingConfigError) {
      logger.error(
        { code: err.code },
        "Stripe webhook refused: webhook secret is not configured",
      );
      return NextResponse.json(
        { error: "Billing is not configured", code: err.code },
        { status: 503 },
      );
    }
    if (err instanceof StripeWebhookSignatureError) {
      return NextResponse.json(
        { error: "Invalid signature", code: err.code },
        { status: 400 },
      );
    }
    logger.error(
      { errName: err instanceof Error ? err.name : "unknown" },
      "Stripe webhook verification failed",
    );
    return NextResponse.json(
      { error: "Invalid signature", code: "INVALID_SIGNATURE" },
      { status: 400 },
    );
  }

  try {
    const result = await processStripeEvent(event);
    return NextResponse.json({
      received: true,
      duplicate: result.duplicate,
      ignored: result.ignored,
    });
  } catch (err) {
    logger.error(
      {
        eventId: event.id,
        eventType: event.type,
        errName: err instanceof Error ? err.name : "unknown",
      },
      "Stripe webhook processing failed",
    );
    return NextResponse.json(
      { error: "Webhook processing failed", code: "WEBHOOK_PROCESSING_FAILED" },
      { status: 500 },
    );
  }
}
