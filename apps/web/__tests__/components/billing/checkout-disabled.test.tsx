import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ProPricing from "@/components/ProPricing";
import FeatureComparisonTable from "@/components/subscription/FeatureComparisonTable";
import { getPublicPlans } from "@/lib/billing/plans";

vi.mock("@/lib/auth/pro", () => ({
  isOpenAccessPreviewEnabled: () => false,
  isProUser: async () => false,
}));

import PricingPage from "@/app/pricing/page";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("pricing while paid checkout is off", () => {
  it.each([false, true])(
    "disables every paid plan button (display-only: %s)",
    (displayOnly) => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      const plans = getPublicPlans().map((p) => ({
        ...p,
        checkoutReady: true,
      }));
      render(
        displayOnly ? (
          <ProPricing />
        ) : (
          <ProPricing plans={plans} checkoutConfigured />
        ),
      );
      const buttons = screen.getAllByRole("button", {
        name: "Paid checkout is not available.",
      });
      expect(buttons).toHaveLength(3);
      for (const button of buttons) {
        expect(button).toBeDisabled();
        fireEvent.click(button);
      }
      expect(fetchMock).not.toHaveBeenCalled();
      expect(screen.queryByRole("button", { name: /subscribe/i })).toBeNull();
      const text = document.body.textContent ?? "";
      expect(text).not.toMatch(/waitlist|wait list/i);
      expect(text).not.toContain("Instant access");
      expect(text).not.toMatch(/Most Popular|Best Value/);
    },
  );

  it("reads the server flag on the pricing page, defaulting to off", async () => {
    vi.stubEnv("CHECKOUT_ENABLED", undefined);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_placeholder_not_real");
    vi.stubEnv("STRIPE_PRICE_WEEKLY", "price_test_weekly");
    vi.stubEnv("STRIPE_PRICE_MONTHLY", "price_test_monthly");
    vi.stubEnv("STRIPE_PRICE_YEARLY", "price_test_yearly");

    const first = render(await PricingPage());
    expect(
      screen.getAllByRole("button", {
        name: "Paid checkout is not available.",
      }),
    ).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Subscribe" })).toBeNull();
    first.unmount();

    vi.stubEnv("CHECKOUT_ENABLED", "true");
    render(await PricingPage());
    expect(screen.getAllByRole("button", { name: "Subscribe" })).toHaveLength(
      3,
    );
  });

  it("shows the corrected comparison rows", () => {
    const { container } = render(
      <FeatureComparisonTable upgradeIntent="upgrade" />,
    );
    const kei = container.querySelector('[data-feature-id="kei-lines"]')!;
    expect(kei.textContent).toContain(
      "KEI lines are not available while model data is unavailable. Football KEI coming soon.",
    );
    expect(kei.querySelectorAll("td")[1]).toHaveTextContent("Coming soon");
    const notes = container.querySelector(
      '[data-feature-id="insights-desk-notes"]',
    )!;
    expect(notes.textContent).toContain(
      "Insights summaries only. Full Pro desk notes are not available yet.",
    );
    expect(notes.querySelectorAll("td")[1]).toHaveTextContent("Teaser");
    expect(
      screen.getByRole("heading", { name: "Pro tools" }),
    ).toBeInTheDocument();
  });
});
