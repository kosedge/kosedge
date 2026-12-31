import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SubscriptionStatus } from "#prisma";
import { BillingStatusPanel } from "@/components/billing/BillingStatusPanel";

const future = new Date("2030-01-01T00:00:00.000Z");
const grace = new Date("2027-01-03T00:00:00.000Z");

describe("BillingStatusPanel", () => {
  it("shows a failed-payment notice with a portal link", () => {
    render(
      <BillingStatusPanel
        subscriptionStatus={SubscriptionStatus.PAST_DUE}
        subscriptionPlan="monthly"
        subscriptionEnd={future}
        graceUntil={grace}
        cancelAtPeriodEnd={false}
        billingDisputeOpen={false}
        entitled={true}
        portalAction={<a href="/api/billing/portal">Update payment method</a>}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Payment failed");
    expect(
      screen.getByRole("link", { name: "Update payment method" }),
    ).toBeTruthy();
    expect(screen.getByText(/grace through 2027-01-03/)).toBeTruthy();
  });

  it("shows cancel-at-period-end with access until the paid date", () => {
    render(
      <BillingStatusPanel
        subscriptionStatus={SubscriptionStatus.CANCELLED}
        subscriptionPlan="monthly"
        subscriptionEnd={future}
        graceUntil={null}
        cancelAtPeriodEnd={true}
        billingDisputeOpen={false}
        entitled={true}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Cancels at period end",
    );
    expect(
      screen.getByText(/You keep Pro access until 2030-01-01/),
    ).toBeTruthy();
    expect(screen.getByText("Access until")).toBeTruthy();
  });

  it("shows a clear renewal date for an active subscription", () => {
    render(
      <BillingStatusPanel
        subscriptionStatus={SubscriptionStatus.ACTIVE}
        subscriptionPlan="monthly"
        subscriptionEnd={future}
        graceUntil={null}
        cancelAtPeriodEnd={false}
        billingDisputeOpen={false}
        entitled={true}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Renewal");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Renews on 2030-01-01.",
    );
  });
});
