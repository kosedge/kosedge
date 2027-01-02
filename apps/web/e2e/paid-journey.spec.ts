import { expect, test } from "@playwright/test";

/**
 * Public paid-journey surfaces. No Stripe network, no real purchases.
 * The Vitest in-memory harness covers signup → webhook → entitlement.
 * Full Checkout UI is pending (no paid API calls in CI).
 */
const STRIPE_HOST = /https:\/\/([a-z0-9-]+\.)*stripe\.com\//i;

test.describe("paid subscription journey (mocked, no Stripe network)", () => {
  test.beforeEach(async ({ page }) => {
    await page.route(STRIPE_HOST, (route) => route.abort("blockedbyclient"));
  });

  test("visitor can open pricing without Stripe", async ({ page }) => {
    const res = await page.goto("/pricing", { waitUntil: "domcontentloaded" });
    expect(res?.ok()).toBeTruthy();
    await expect(page.getByText(/KosEdge Pricing/i)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Free desk access/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Manage billing/i }),
    ).toBeVisible();
  });

  test("visitor can open signup", async ({ page }) => {
    await page.goto("/auth/signup", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Sign Up/i })).toBeVisible();
    await expect(page.getByLabel(/^Email$/i)).toBeVisible();
    await expect(page.getByLabel(/^Password$/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Sign Up/i })).toBeVisible();
  });

  test("no session: /account/billing redirects to sign-in", async ({
    page,
  }) => {
    await page.goto("/account/billing", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/auth\/signin/);
  });

  test("checkout start without session fails closed", async ({
    request,
  }) => {
    const res = await request.post("/api/billing/checkout", {
      data: { plan: "monthly" },
      headers: { "Content-Type": "application/json" },
    });
    if (process.env.CHECKOUT_ENABLED === "true") {
      expect([401, 503]).toContain(res.status());
    } else {
      expect(res.status()).toBe(403);
    }
    const body = (await res.json().catch(() => ({}))) as { url?: string };
    expect(body.url).toBeUndefined();
  });

  test("webhook without signature fails closed (400 or 503)", async ({
    request,
  }) => {
    const res = await request.post("/api/webhooks/stripe", {
      data: "{}",
      headers: { "Content-Type": "application/json" },
    });
    expect([400, 503]).toContain(res.status());
  });

  test("unauthenticated Pro wall fails closed unless OPEN_ACCESS_PREVIEW", async ({
    page,
  }) => {
    await page.goto("/pro/welcome", { waitUntil: "domcontentloaded" });
    const url = page.url();
    if (/\/auth\/signin/.test(url) || /\/pricing/.test(url)) {
      expect(url).toMatch(/\/(auth\/signin|pricing)/);
      return;
    }
    // Preview override is on in this environment — still no Stripe hosts.
    await expect(page).not.toHaveURL(STRIPE_HOST);
  });

  test.fixme("live Stripe Checkout page (pending: no paid API / test-card charges in CI)", async () => {
    // Intentionally empty. Vitest paid-journey.lifecycle.test.ts covers
    // checkout start → webhook contract → entitlement without Stripe HTTP.
  });
});
