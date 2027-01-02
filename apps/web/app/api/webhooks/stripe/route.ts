import { NextResponse } from "next/server";
import {
  BillingConfigError,
  getStripeWebhookSecret,
  isStripeLiveEnabled,
} from "@/lib/billing/config";
import { getStripeWebhookClient } from "@/lib/billing/stripe";
import { processStripeEvent } from "@/lib/billing/webhooks";
import { billingLogContext } from "@/lib/billing/log";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Stripe webhook. Signature verified against STRIPE_WEBHOOK_SECRET.
 * Raw body only — never JSON.parse before constructEvent.
 */
export async function POST(req: Request): Promise<Response> {
  let secret: string;
  try {
    secret = getStripeWebhookSecret();
  } catch (err) {
    const code =
      err instanceof BillingConfigError ? err.code : "WEBHOOK_SECRET_MISSING";
    logger.error(billingLogContext({ code }), "stripe webhook secret missing");
    return NextResponse.json(
      { error: "Webhook not configured", code },
      { status: 503 },
    );
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature", code: "SIGNATURE_MISSING" },
      { status: 400 },
    );
  }

  const payload = await req.text();

  let event;
  try {
    const stripe = getStripeWebhookClient();
    event = await stripe.webhooks.constructEventAsync(
      payload,
      signature,
      secret,
    );
  } catch (err) {
    if (err instanceof BillingConfigError) {
      return NextResponse.json(
        { error: "Billing is not configured", code: err.code },
        { status: 503 },
      );
    }
    logger.warn(
      billingLogContext({ code: "SIGNATURE_INVALID" }),
      "stripe webhook signature invalid",
    );
    return NextResponse.json(
      { error: "Invalid signature", code: "SIGNATURE_INVALID" },
      { status: 400 },
    );
  }

  const liveEnabled = isStripeLiveEnabled();
  if (event.livemode === true && !liveEnabled) {
    logger.warn(
      billingLogContext({
        eventId: event.id,
        type: event.type,
        code: "LIVE_MODE_LOCKED",
      }),
      "rejected live-mode Stripe event while STRIPE_LIVE_ENABLED is closed",
    );
    return NextResponse.json(
      { error: "Live mode locked", code: "LIVE_MODE_LOCKED" },
      { status: 400 },
    );
  }
  if (event.livemode !== true && liveEnabled) {
    logger.warn(
      billingLogContext({
        eventId: event.id,
        type: event.type,
        code: "TEST_MODE_IN_LIVE",
      }),
      "rejected test-mode Stripe event while STRIPE_LIVE_ENABLED is true",
    );
    return NextResponse.json(
      { error: "Test mode event rejected", code: "TEST_MODE_IN_LIVE" },
      { status: 400 },
    );
  }

  try {
    const result = await processStripeEvent({
      id: event.id,
      type: event.type,
      created: event.created,
      livemode: event.livemode,
      data: {
        object: event.data.object as unknown as Record<string, unknown>,
      },
    });
    return NextResponse.json({ received: true, result });
  } catch {
    logger.error(
      billingLogContext({
        eventId: event.id,
        type: event.type,
        code: "HANDLER_FAILED",
      }),
      "stripe webhook handler failed",
    );
    return NextResponse.json(
      { error: "Handler failed", code: "HANDLER_FAILED" },
      { status: 500 },
    );
  }
}
