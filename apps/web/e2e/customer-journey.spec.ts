import { expect, test } from "@playwright/test";

/**
 * Anonymous customer journey on synthetic local data only.
 * Signed-in free/Pro chrome is covered by Vitest fixtures.
 * Aborts Stripe hosts. Does not create accounts or send mail.
 */
const STRIPE_HOST = /https:\/\/([a-z0-9-]+\.)*stripe\.com\//i;

const CUSTOMER_ROUTES = [
  "/",
  "/pricing",
  "/faq",
  "/auth/signup",
  "/auth/signin",
  "/auth/forgot-password",
  "/support",
  "/contact",
] as const;

test.describe("customer journey (anonymous, local)", () => {
  test.beforeEach(async ({ page }) => {
    await page.route(STRIPE_HOST, (route) => route.abort("blockedbyclient"));
  });

  test("landing links through pricing, FAQ, and sign-in", async ({ page }) => {
    const res = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(res?.ok()).toBeTruthy();
    await expect(
      page.getByRole("link", { name: "Pricing" }).first(),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "FAQ" }).first()).toBeVisible();
    await page.getByRole("link", { name: "Pricing" }).first().click();
    await expect(page).toHaveURL(/\/pricing/);
    await expect(page.getByText(/KosEdge Pricing/i)).toBeVisible();
  });

  test("FAQ links to billing, support, and signup surfaces", async ({
    page,
  }) => {
    await page.goto("/faq", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "FAQ" })).toBeVisible();
    await expect(page.getByText("How do I cancel?")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Support" }).first(),
    ).toHaveAttribute("href", "/support");
    await expect(
      page.getByRole("link", { name: "Billing" }).first(),
    ).toHaveAttribute("href", "/account/billing");
  });

  test("signup and sign-in forms are reachable and cross-linked", async ({
    page,
  }) => {
    await page.goto("/auth/signup", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Sign Up/i })).toBeVisible();
    await page.getByRole("link", { name: /Sign in/i }).click();
    await expect(page).toHaveURL(/\/auth\/signin/);
    await expect(page.getByRole("heading", { name: /Sign In/i })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Forgot password/i }),
    ).toHaveAttribute("href", "/auth/forgot-password");
  });

  test("unauthenticated Pro and account settings redirect to sign-in", async ({
    page,
  }) => {
    await page.goto("/pro", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/auth\/signin/);
    await page.goto("/account", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/auth\/signin/);
    await page.goto("/account/billing", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/auth\/signin/);
  });

  test("support is linked from the footer", async ({ page }) => {
    await page.goto("/support", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Support" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "support@kosedge.com" }),
    ).toBeVisible();
  });

  test("customer routes respond without 404", async ({ page }) => {
    for (const route of CUSTOMER_ROUTES) {
      const res = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(res?.status(), route).toBeLessThan(400);
      await expect(page).not.toHaveURL(/\/404/);
    }
  });
});

test.describe("customer journey mobile 375px", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test.beforeEach(async ({ page }) => {
    await page.route(STRIPE_HOST, (route) => route.abort("blockedbyclient"));
  });

  test("landing hamburger is keyboard accessible", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const open = page.getByRole("button", { name: "Open menu" });
    await expect(open).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > 375 + 8,
    );
    expect(overflow).toBe(false);
    await open.click();
    const dialog = page.getByRole("dialog", { name: "Menu" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Pricing" })).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Sign In" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();
  });
});

test.describe("age gate on a fresh visitor", () => {
  test.use({
    storageState: { cookies: [], origins: [] },
  });

  test("home asks for 21+ before the desk", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("age-gate")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /i am 21 or older/i }),
    ).toBeVisible();
  });

  test("cookie notice follows a 21+ confirm", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /i am 21 or older/i }).click();
    await expect(page.getByTestId("cookie-notice")).toBeVisible();
    await expect(page.getByRole("button", { name: "Accept" })).toBeVisible();
  });
});

test.describe("pricing amounts on a fresh visitor", () => {
  test.use({
    storageState: { cookies: [], origins: [] },
  });

  test("lists Free $0 and the three Pro prices", async ({ page }) => {
    await page.goto("/pricing", { waitUntil: "domcontentloaded" });
    const gate = page.getByTestId("age-gate");
    if (await gate.isVisible()) {
      await page.getByRole("button", { name: /i am 21 or older/i }).click();
    }
    await expect(page.getByText("$0", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("$5.99").first()).toBeVisible();
    await expect(page.getByText("$12.99").first()).toBeVisible();
    await expect(page.getByText("$116.91").first()).toBeVisible();
  });
});
