import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const webRoot = process.cwd();

function readRel(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}

describe("billing source contracts", () => {
  it("OPEN_ACCESS_PREVIEW remains fail-closed in pro.ts (PR #676)", () => {
    const pro = readRel("lib/auth/pro.ts");
    expect(pro).toContain("isOpenAccessPreviewEnabled");
    expect(pro).toContain('=== "true"');
    expect(pro).toContain("NEXT_PUBLIC_OPEN_ACCESS_PREVIEW is UI-only");
    expect(pro).toContain("isPaidEntitlementActive");
  });

  it("entitlement does not read client-side flags", () => {
    const entitlement = readRel("lib/billing/entitlement.ts");
    expect(entitlement).not.toMatch(/process\.env\.NEXT_PUBLIC_/);
    expect(entitlement).not.toMatch(/process\.env\.OPEN_ACCESS_PREVIEW/);
    expect(entitlement).not.toContain("localStorage");
    expect(entitlement).not.toContain("document.cookie");
  });

  it("webhook verifies stripe-signature and is idempotent", () => {
    const route = readRel("app/api/webhooks/stripe/route.ts");
    expect(route).toContain("verifyStripeWebhookEvent");
    expect(route).toContain("stripe-signature");
    const webhook = readRel("lib/billing/webhook.ts");
    expect(webhook).toContain("stripeWebhookEvent");
    expect(webhook).toContain("customer.subscription.created");
    expect(webhook).toContain("customer.subscription.updated");
    expect(webhook).toContain("customer.subscription.deleted");
    expect(webhook).toContain("invoice.payment_failed");
    expect(webhook).toContain("charge.dispute");
  });

  it("Stripe client refuses live keys and never logs secret values", () => {
    const client = readRel("lib/billing/stripe-client.ts");
    expect(client).toContain("sk_test_");
    expect(client).toContain("STRIPE_SECRET_KEY");
    expect(client).not.toMatch(/sk_live_[A-Za-z0-9]+/);
    expect(client).not.toContain("console.log(key");
  });

  it("pricing UI does not hardcode paid prices", () => {
    const pricing = readRel("components/ProPricing.tsx");
    expect(pricing).not.toContain("$5.99");
    expect(pricing).not.toContain("$12.99");
    expect(pricing).not.toContain("$116.91");
    expect(pricing).toContain("displayPrice");
  });

  it("does not expose Stripe secrets via NEXT_PUBLIC_", () => {
    const env = readRel("lib/config/env.ts");
    expect(env).not.toContain("NEXT_PUBLIC_STRIPE_SECRET_KEY");
    expect(env).not.toContain("NEXT_PUBLIC_STRIPE_WEBHOOK_SECRET");
  });
});
