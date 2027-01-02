import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ProPricing from "@/components/ProPricing";
import { MONTHLY_PLAN, WEEKLY_PLAN, YEARLY_PLAN } from "@/lib/config/pricing";

describe("ProPricing", () => {
  it("renders the live list prices from config", () => {
    render(<ProPricing />);
    expect(screen.queryByText(/pricing coming soon/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("plan-price-free")).toHaveTextContent("$0");
    expect(screen.getByTestId("plan-price-weekly")).toHaveTextContent(
      WEEKLY_PLAN.price,
    );
    expect(screen.getByTestId("plan-price-monthly")).toHaveTextContent(
      MONTHLY_PLAN.price,
    );
    expect(screen.getByTestId("plan-price-yearly")).toHaveTextContent(
      YEARLY_PLAN.price,
    );
    expect(screen.getByText("per week")).toBeInTheDocument();
    expect(screen.getByText("per month")).toBeInTheDocument();
    expect(screen.getByText("per year")).toBeInTheDocument();
    expect(screen.getByText("$5.99")).toBeInTheDocument();
    expect(screen.getByText("$12.99")).toBeInTheDocument();
    expect(screen.getByText("$116.91")).toBeInTheDocument();
  });

  it("keeps paid plan CTAs enabled (no checkout from this page)", () => {
    render(<ProPricing checkoutEnabled />);
    const explore = screen.getAllByRole("button", { name: "Explore Pro" });
    expect(explore.length).toBeGreaterThanOrEqual(3);
    for (const button of explore) {
      expect(button).not.toBeDisabled();
    }
  });
});
