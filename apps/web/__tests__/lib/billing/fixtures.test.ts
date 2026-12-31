/**
 * Webhook fixtures are 2026-12-16.endive (stripe 23.4.0 LatestApiVersion).
 * Shapes are derived from the installed SDK type definitions and MUST NOT
 * include includable or expanded fields:
 *
 * - Invoice.payments?: ApiList<InvoicePayment> is includable, not delivered
 *   (esm/resources/Invoices.d.ts).
 * - Invoice.parent.subscription_details.subscription: string | Subscription
 *   (Invoice.Parent.SubscriptionDetails in esm/resources/Invoices.d.ts).
 *   Invoice has no top-level subscription on the retrieve object.
 * - InvoicePayment.invoice: string | Invoice; InvoicePayment.payment.payment_intent
 *   when type is payment_intent. payment.charge is only surfaced when the charge
 *   is not associated with a PaymentIntent (InvoicePayments.d.ts).
 * - Charge.payment_intent: string | PaymentIntent | null; Charge has no invoice
 *   field (esm/resources/Charges.d.ts). ChargeSucceededEvent (Events.d.ts).
 * - Dispute.charge: string | Charge; Dispute.payment_intent: string | PaymentIntent | null;
 *   Dispute has no customer field (esm/resources/Disputes.d.ts).
 * - Checkout.Session.payment_intent is for payment mode only
 *   (Checkout/Sessions.d.ts). Subscription-mode sessions deliver subscription +
 *   payment_status ('paid' | 'unpaid' | 'no_payment_required').
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const fixturesDir = dirname(fileURLToPath(import.meta.url)) + "/fixtures";

function loadJson(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(fixturesDir, name), "utf8")) as Record<
    string,
    unknown
  >;
}

function walk(value: unknown, visit: (obj: Record<string, unknown>) => void) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit);
    return;
  }
  const rec = value as Record<string, unknown>;
  visit(rec);
  for (const nested of Object.values(rec)) walk(nested, visit);
}

describe("billing webhook fixtures (pinned 2026-12-16.endive)", () => {
  const files = readdirSync(fixturesDir).filter((name) =>
    name.endsWith(".json"),
  );

  it("pins every fixture to 2026-12-16.endive", () => {
    expect(files.length).toBeGreaterThan(10);
    for (const name of files) {
      const event = loadJson(name);
      expect(event.api_version, name).toBe("2026-12-16.endive");
      expect(event.livemode).toBe(false);
    }
  });

  it("uses unexpanded ids and omits includable/expanded fields", () => {
    for (const name of files) {
      const event = loadJson(name);
      const obj = (event.data as { object: Record<string, unknown> }).object;
      walk(obj, (node) => {
        if (node.object === "invoice") {
          expect(node.subscription, name).toBeUndefined();
          expect(node.payments, name).toBeUndefined();
        }
        if (node.object === "charge") {
          expect(node.invoice, name).toBeUndefined();
        }
        if (node.object === "payment_intent") {
          expect(node.invoice, name).toBeUndefined();
        }
        if (node.object === "invoice_payment") {
          const payment = node.payment as
            | { type?: string; charge?: unknown }
            | undefined;
          if (payment?.type === "payment_intent") {
            expect(payment.charge, name).toBeUndefined();
          }
        }
        if (node.object === "dispute") {
          expect(node.customer, name).toBeUndefined();
          if (node.charge !== undefined) {
            expect(typeof node.charge, name).toBe("string");
          }
        }
        if (node.object === "checkout.session") {
          if (node.mode === "subscription") {
            expect(node.payment_intent, name).toBeUndefined();
          }
          if (node.customer !== undefined) {
            expect(typeof node.customer, name).toBe("string");
          }
          if (node.subscription !== undefined) {
            expect(typeof node.subscription, name).toBe("string");
          }
        }
      });
    }
  });
});
