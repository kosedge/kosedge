import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProPricing from "@/components/ProPricing";
import type { PublicPlan } from "@/lib/billing/plans";

const monthly: PublicPlan = {
  id: "monthly",
  title: "Monthly",
  cadence: "per month",
  description: "Monthly Pro access.",
  highlight: true,
  displayPrice: "Set at checkout",
  checkoutReady: true,
  priceEnvName: "STRIPE_PRICE_MONTHLY",
};

const weekly: PublicPlan = {
  id: "weekly",
  title: "Weekly",
  cadence: "per week",
  description: "Pro access for a short look. Cancel anytime.",
  badge: "Check Us Out",
  displayPrice: "Set at checkout",
  checkoutReady: true,
  priceEnvName: "STRIPE_PRICE_WEEKLY",
};

const yearly: PublicPlan = {
  id: "yearly",
  title: "Yearly",
  cadence: "per year",
  description: "Yearly Pro access.",
  displayPrice: "Set at checkout",
  checkoutReady: true,
  priceEnvName: "STRIPE_PRICE_YEARLY",
};

const plans = [weekly, monthly, yearly];

describe("ProPricing checkout start (mocked, no Stripe network)", () => {
  const hrefSetter = vi.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    hrefSetter.mockReset();
    vi.stubGlobal(
      "location",
      new Proxy(
        { href: "http://localhost/pricing" },
        {
          get(target, prop) {
            return target[prop as keyof typeof target];
          },
          set(target, prop, value) {
            if (prop === "href") hrefSetter(value);
            (target as Record<string, unknown>)[String(prop)] = value;
            return true;
          },
        },
      ),
    );
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    global.fetch = originalFetch;
  });

  it("sends a visitor to sign-in instead of Stripe when Subscribe is clicked", async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => ({}),
    } as Response);

    render(
      <ProPricing
        checkoutEnabled
        openAccessPreview={false}
        plans={plans}
        checkoutConfigured
      />,
    );

    await userEvent.click(
      screen.getAllByRole("button", { name: "Subscribe" })[0],
    );

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/auth/session",
      expect.objectContaining({ credentials: "same-origin" }),
    );
    expect(hrefSetter).toHaveBeenCalledWith(
      expect.stringMatching(/^\/auth\/signin\?callbackUrl=/),
    );
    expect(JSON.stringify(hrefSetter.mock.calls)).not.toContain("stripe.com");
    expect(JSON.stringify(vi.mocked(global.fetch).mock.calls)).not.toContain(
      "/api/billing/checkout",
    );
  });

  it("starts mocked checkout for a signed-in user without a live payment call", async () => {
    vi.mocked(global.fetch).mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/auth/session")) {
        return {
          ok: true,
          json: async () => ({
            user: { id: "user_1", email: "visitor@example.com" },
          }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => ({
          url: "https://checkout.stripe.com/test-mock",
          id: "cs_test_1",
        }),
      } as Response;
    });

    render(
      <ProPricing
        checkoutEnabled
        openAccessPreview={false}
        plans={plans}
        checkoutConfigured
      />,
    );

    const subscribe = screen.getAllByRole("button", { name: "Subscribe" });
    await userEvent.click(subscribe[1] ?? subscribe[0]);

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/billing/checkout",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"plan":'),
      }),
    );
    expect(hrefSetter).toHaveBeenCalledWith(
      "https://checkout.stripe.com/test-mock",
    );
  });

  it("does not call checkout when OPEN_ACCESS_PREVIEW is on", async () => {
    render(
      <ProPricing
        checkoutEnabled
        openAccessPreview
        plans={plans}
        checkoutConfigured
      />,
    );

    await userEvent.click(
      screen.getAllByRole("button", { name: "Explore Pro" })[0],
    );

    expect(global.fetch).not.toHaveBeenCalled();
    expect(hrefSetter).toHaveBeenCalledWith("/pro");
  });

  it("keeps Subscribe disabled when checkout is not configured", () => {
    const closed: PublicPlan[] = plans.map((p) => ({
      ...p,
      checkoutReady: false,
    }));

    render(
      <ProPricing
        checkoutEnabled
        openAccessPreview={false}
        plans={closed}
        checkoutConfigured={false}
      />,
    );

    for (const button of screen.getAllByRole("button", {
      name: "Checkout not configured",
    })) {
      expect(button).toBeDisabled();
    }
    expect(
      screen.getByText(/Paid checkout is test-mode only/i),
    ).toBeInTheDocument();
  });
});
