import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProPricing from "@/components/ProPricing";
import { useSession } from "next-auth/react";
import type { PublicPlan } from "@/lib/billing/plans";

const monthly: PublicPlan = {
  id: "monthly",
  title: "Monthly",
  cadence: "per month",
  description: "Most popular for the ongoing season desk.",
  badge: "Most Popular",
  highlight: true,
  displayPrice: "Set at checkout",
  checkoutReady: true,
  priceEnvName: "STRIPE_PRICE_MONTHLY",
};

const weekly: PublicPlan = {
  id: "weekly",
  title: "Weekly",
  cadence: "per week",
  description: "Full Pro desk for a short look. Cancel anytime.",
  badge: "Check Us Out",
  displayPrice: "Set at checkout",
  checkoutReady: true,
  priceEnvName: "STRIPE_PRICE_WEEKLY",
};

const yearly: PublicPlan = {
  id: "yearly",
  title: "Yearly",
  cadence: "per year",
  description: "Best long-term rate for a full season process.",
  badge: "Best Value",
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
    vi.mocked(useSession).mockReturnValue({
      data: null,
      status: "unauthenticated",
    } as ReturnType<typeof useSession>);

    render(
      <ProPricing openAccessPreview={false} plans={plans} checkoutConfigured />,
    );

    await userEvent.click(
      screen.getAllByRole("button", { name: "Subscribe" })[0],
    );

    expect(global.fetch).not.toHaveBeenCalled();
    expect(hrefSetter).toHaveBeenCalledWith(
      expect.stringMatching(/^\/auth\/signin\?callbackUrl=/),
    );
    expect(JSON.stringify(hrefSetter.mock.calls)).not.toContain("stripe.com");
  });

  it("starts mocked checkout for a signed-in user without a live payment call", async () => {
    vi.mocked(useSession).mockReturnValue({
      data: {
        user: { id: "user_1", email: "visitor@example.com" },
      },
      status: "authenticated",
    } as ReturnType<typeof useSession>);
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        url: "https://checkout.stripe.com/test-mock",
        id: "cs_test_1",
      }),
    } as Response);

    render(
      <ProPricing openAccessPreview={false} plans={plans} checkoutConfigured />,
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
    vi.mocked(useSession).mockReturnValue({
      data: null,
      status: "unauthenticated",
    } as ReturnType<typeof useSession>);

    render(<ProPricing openAccessPreview plans={plans} checkoutConfigured />);

    await userEvent.click(
      screen.getAllByRole("button", { name: "Explore Pro" })[0],
    );

    expect(global.fetch).not.toHaveBeenCalled();
    expect(hrefSetter).toHaveBeenCalledWith("/pro/welcome");
  });

  it("keeps Subscribe disabled when checkout is not configured", () => {
    const closed: PublicPlan[] = plans.map((p) => ({
      ...p,
      checkoutReady: false,
    }));
    vi.mocked(useSession).mockReturnValue({
      data: {
        user: { id: "user_1", email: "visitor@example.com" },
      },
      status: "authenticated",
    } as ReturnType<typeof useSession>);

    render(
      <ProPricing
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
