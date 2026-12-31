/**
 * Webhook fixtures are 2026-12-16.endive (stripe 23.4.0 LatestApiVersion).
 * Shapes are derived from the installed SDK type definitions:
 *
 * - Dispute.charge: string | Charge; Dispute.payment_intent: string | PaymentIntent | null;
 *   Dispute has no customer field (esm/resources/Disputes.d.ts).
 * - Charge.payment_intent: string | PaymentIntent | null; Charge has no invoice field
 *   (esm/resources/Charges.d.ts).
 * - Invoice.parent.subscription_details.subscription: string | Subscription
 *   (Invoice.Parent.SubscriptionDetails in esm/resources/Invoices.d.ts).
 *   Invoice has no top-level subscription on the retrieve object.
 * - Invoice.payments?: ApiList<InvoicePayment>; InvoicePayment.payment.charge /
 *   payment_intent are unexpanded ids in these fixtures (InvoicePayments.d.ts).
 * - Checkout.Session.customer / subscription / payment_intent are string | object | null
 *   (Checkout/Sessions.d.ts) — fixtures use unexpanded ids.
 * - SubscriptionItem.current_period_start / current_period_end
 *   (SubscriptionItems.d.ts); Subscription retrieve has no top-level current_period_*.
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

  it("uses unexpanded ids and endive invoice/charge linkage", () => {
    for (const name of files) {
      const event = loadJson(name);
      const obj = (event.data as { object: Record<string, unknown> }).object;
      walk(obj, (node) => {
        if (node.object === "invoice") {
          expect(node.subscription, name).toBeUndefined();
        }
        if (node.object === "charge") {
          expect(node.invoice, name).toBeUndefined();
        }
        if (node.object === "payment_intent") {
          expect(node.invoice, name).toBeUndefined();
        }
        if (node.object === "dispute") {
          expect(node.customer, name).toBeUndefined();
          if (node.charge !== undefined) {
            expect(typeof node.charge, name).toBe("string");
          }
        }
      });
    }
  });
});
