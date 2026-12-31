import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SubscriptionStatus, UserRole } from "#prisma";
import { BillingStatusPanel } from "@/components/billing/BillingStatusPanel";
import {
  isPaidSubscriptionEntitled,
  isRoleEntitled,
  isSubscriptionEntitled,
} from "@/lib/billing/entitlement";

const now = new Date("2026-12-31T12:00:00.000Z");
const future = new Date("2030-01-01T00:00:00.000Z");
const past = new Date("2026-01-01T00:00:00.000Z");
const graceFuture = new Date("2027-01-03T00:00:00.000Z");
const gracePast = new Date("2026-12-01T00:00:00.000Z");

type PanelInput = {
  status: SubscriptionStatus | null;
  end: Date | null;
  grace: Date | null;
  cancel: boolean;
  dispute?: boolean;
  role?: UserRole;
};

function flags(input: PanelInput) {
  const entitlementInput = {
    role: input.role ?? UserRole.USER,
    subscriptionStatus: input.status,
    subscriptionEnd: input.end,
    graceUntil: input.grace,
    billingDisputeOpen: input.dispute === true,
    now,
  };
  return {
    entitled: isSubscriptionEntitled(entitlementInput),
    paidEntitled: isPaidSubscriptionEntitled(entitlementInput),
  };
}

function assertNoCustomerGrace() {
  const text = document.body.textContent ?? "";
  expect(text).not.toMatch(/grace/i);
  expect(text).not.toContain("2027-01-03");
  expect(text).not.toContain("2026-12-01");
}

function renderPanel(input: PanelInput) {
  const { entitled, paidEntitled } = flags(input);
  const role = input.role ?? UserRole.USER;
  render(
    <BillingStatusPanel
      subscriptionStatus={input.status}
      subscriptionPlan="monthly"
      subscriptionEnd={input.end}
      cancelAtPeriodEnd={input.cancel}
      billingDisputeOpen={input.dispute === true}
      entitled={entitled}
      paidEntitled={paidEntitled}
      roleEntitled={isRoleEntitled(role)}
      now={now}
    />,
  );
  assertNoCustomerGrace();
  return { entitled, paidEntitled };
}

function textOrEmpty(el: HTMLElement | null): string {
  return el?.textContent ?? "";
}

describe("BillingStatusPanel", () => {
  it("shows an incomplete-or-past-due notice with a portal link", () => {
    render(
      <BillingStatusPanel
        subscriptionStatus={SubscriptionStatus.PAST_DUE}
        subscriptionPlan="monthly"
        subscriptionEnd={future}
        cancelAtPeriodEnd={false}
        billingDisputeOpen={false}
        entitled={true}
        paidEntitled={true}
        now={now}
        portalAction={<a href="/api/billing/portal">Update payment method</a>}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your subscription payment is incomplete or past due.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("keep Pro access");
    expect(
      screen.getByRole("link", { name: "Update payment method" }),
    ).toBeTruthy();
    assertNoCustomerGrace();
  });

  it("shows cancel-at-period-end with access until the stored period-end date", () => {
    render(
      <BillingStatusPanel
        subscriptionStatus={SubscriptionStatus.CANCELLED}
        subscriptionPlan="monthly"
        subscriptionEnd={future}
        cancelAtPeriodEnd={true}
        billingDisputeOpen={false}
        entitled={true}
        paidEntitled={true}
        now={now}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Cancels at period end",
    );
    expect(
      screen.getByText(/You keep Pro access until 2030-01-01/),
    ).toBeTruthy();
    expect(screen.getByText("Access until")).toBeTruthy();
    assertNoCustomerGrace();
  });

  it("shows a clear renewal date for an active subscription", () => {
    render(
      <BillingStatusPanel
        subscriptionStatus={SubscriptionStatus.ACTIVE}
        subscriptionPlan="monthly"
        subscriptionEnd={future}
        cancelAtPeriodEnd={false}
        billingDisputeOpen={false}
        entitled={true}
        paidEntitled={true}
        now={now}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Renewal");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Renews on 2030-01-01.",
    );
    assertNoCustomerGrace();
  });

  it("complimentary PRO paid-cancel does not claim Pro access ends at the paid date", () => {
    render(
      <BillingStatusPanel
        subscriptionStatus={SubscriptionStatus.CANCELLED}
        subscriptionPlan="monthly"
        subscriptionEnd={future}
        cancelAtPeriodEnd={true}
        billingDisputeOpen={false}
        entitled={true}
        paidEntitled={true}
        roleEntitled={true}
        now={now}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Your paid subscription is set to cancel on 2030-01-01. Your account role keeps Pro access.",
    );
    expect(screen.queryByText(/You keep Pro access until/)).toBeNull();
    expect(screen.queryByText("Access until")).toBeNull();
    assertNoCustomerGrace();
  });
});

describe("BillingStatusPanel state matrix", () => {
  it("active: future renewal, Pro access, no cancel banner", () => {
    renderPanel({
      status: SubscriptionStatus.ACTIVE,
      end: future,
      grace: null,
      cancel: false,
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Renews on 2030-01-01.",
    );
    expect(screen.queryByText("Renews on —")).toBeNull();
    expect(screen.queryByText(/Cancels at period end/)).toBeNull();
    expect(screen.queryByText("Pro access has ended.")).toBeNull();
    expect(screen.getAllByText("Renews on").length).toBeGreaterThan(0);
    expect(screen.queryByText("Access until")).toBeNull();
    expect(screen.getByText("Pro")).toBeTruthy();
  });

  it("trialing: current period end, no renewal sentence, Pro access", () => {
    renderPanel({
      status: SubscriptionStatus.TRIAL,
      end: future,
      grace: null,
      cancel: false,
    });
    expect(screen.queryByText(/^Renews on 2030-01-01\.$/)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(/Cancels at period end/)).toBeNull();
    expect(screen.getByText("Current period end")).toBeTruthy();
    expect(screen.getByText("Pro")).toBeTruthy();
  });

  it("past_due within grace: keep-access prompt, no grace date in copy", () => {
    renderPanel({
      status: SubscriptionStatus.PAST_DUE,
      end: future,
      grace: graceFuture,
      cancel: false,
    });
    const alert = textOrEmpty(screen.getByRole("alert"));
    expect(alert).toContain(
      "Your subscription payment is incomplete or past due.",
    );
    expect(alert).toContain("to keep Pro access");
    expect(alert).not.toContain("restore Pro access");
    expect(screen.queryByText(/Cancels at period end/)).toBeNull();
    expect(screen.getByText("Current period end")).toBeTruthy();
    expect(screen.getByText("Pro")).toBeTruthy();
  });

  it("past_due after grace: restore-access prompt, Free access", () => {
    renderPanel({
      status: SubscriptionStatus.PAST_DUE,
      end: future,
      grace: gracePast,
      cancel: false,
    });
    const alert = textOrEmpty(screen.getByRole("alert"));
    expect(alert).toContain(
      "Your subscription payment is incomplete or past due.",
    );
    expect(alert).toContain("to restore Pro access");
    expect(alert).not.toContain("to keep Pro access");
    expect(screen.queryByText("Pro access has ended.")).toBeNull();
    expect(screen.getByText("Free")).toBeTruthy();
  });

  it("incomplete (stored as PAST_DUE): same incomplete-or-past-due notice", () => {
    renderPanel({
      status: SubscriptionStatus.PAST_DUE,
      end: future,
      grace: graceFuture,
      cancel: false,
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your subscription payment is incomplete or past due.",
    );
    expect(screen.queryByText("Payment failed")).toBeNull();
  });

  it("unpaid (stored as PAST_DUE): same incomplete-or-past-due notice", () => {
    renderPanel({
      status: SubscriptionStatus.PAST_DUE,
      end: future,
      grace: gracePast,
      cancel: false,
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your subscription payment is incomplete or past due.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("restore Pro access");
  });

  it("canceled-at-period-end (paid): access until stored future date", () => {
    renderPanel({
      status: SubscriptionStatus.CANCELLED,
      end: future,
      grace: null,
      cancel: true,
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "You keep Pro access until 2030-01-01.",
    );
    expect(screen.getByText("Access until")).toBeTruthy();
    expect(screen.queryByText("Current period end")).toBeNull();
    expect(screen.getByText("Pro")).toBeTruthy();
  });

  it("past-due + canceled: no cancel banner; current period end (grace, not subscriptionEnd)", () => {
    renderPanel({
      status: SubscriptionStatus.PAST_DUE,
      end: future,
      grace: graceFuture,
      cancel: true,
    });
    expect(screen.queryByText(/Cancels at period end/)).toBeNull();
    expect(
      screen.queryByText(/You keep Pro access until 2030-01-01/),
    ).toBeNull();
    expect(screen.getByText("Current period end")).toBeTruthy();
    expect(screen.getByRole("alert")).toHaveTextContent("keep Pro access");
    expect(screen.getByText("Pro")).toBeTruthy();
  });

  it("expired: Pro access has ended; current period end; no cancel banner", () => {
    renderPanel({
      status: SubscriptionStatus.EXPIRED,
      end: past,
      grace: null,
      cancel: false,
    });
    expect(screen.getByText("Pro access has ended.")).toBeTruthy();
    expect(screen.queryByText(/Cancels at period end/)).toBeNull();
    expect(screen.queryByText(/^Renews on /)).toBeNull();
    expect(screen.getByText("Current period end")).toBeTruthy();
    expect(screen.getByText("Free")).toBeTruthy();
  });

  it("deletion: expired + cancelAtPeriodEnd does not show Access until", () => {
    renderPanel({
      status: SubscriptionStatus.EXPIRED,
      end: past,
      grace: null,
      cancel: true,
    });
    expect(screen.getByText("Pro access has ended.")).toBeTruthy();
    expect(screen.queryByText("Access until")).toBeNull();
    expect(screen.queryByText(/Cancels at period end/)).toBeNull();
    expect(screen.getByText("Current period end")).toBeTruthy();
  });

  it("refund: expired + cancelAtPeriodEnd uses current period end", () => {
    renderPanel({
      status: SubscriptionStatus.EXPIRED,
      end: past,
      grace: null,
      cancel: true,
    });
    expect(screen.getByText("Pro access has ended.")).toBeTruthy();
    expect(screen.queryByText("Access until")).toBeNull();
    expect(screen.queryByText("Cancel at period end")).toBeNull();
    expect(screen.getByText("Current period end")).toBeTruthy();
    expect(screen.getByText("Free")).toBeTruthy();
  });

  it("dispute: expired + cancelAtPeriodEnd + dispute open, access ended", () => {
    renderPanel({
      status: SubscriptionStatus.EXPIRED,
      end: past,
      grace: null,
      cancel: true,
      dispute: true,
    });
    expect(screen.getByText("Pro access has ended.")).toBeTruthy();
    expect(screen.queryByText("Access until")).toBeNull();
    expect(screen.getByText("Current period end")).toBeTruthy();
    expect(screen.getByText("Free")).toBeTruthy();
  });

  it("active with elapsed period end: never shows a past renewal date or dash", () => {
    renderPanel({
      status: SubscriptionStatus.ACTIVE,
      end: past,
      grace: null,
      cancel: false,
    });
    expect(screen.queryByText(/Renews on 2026-01-01/)).toBeNull();
    expect(screen.queryByText("Renews on —")).toBeNull();
    expect(screen.getByText("Current period end")).toBeTruthy();
    expect(screen.getByText("Free")).toBeTruthy();
  });
});

describe.each([UserRole.PRO, UserRole.ADMIN] as const)(
  "BillingStatusPanel complimentary %s state matrix",
  (role) => {
    it(`${role} active: still entitled; renewal when paid period is future`, () => {
      renderPanel({
        role,
        status: SubscriptionStatus.ACTIVE,
        end: future,
        grace: null,
        cancel: false,
      });
      expect(screen.getByText("Pro")).toBeTruthy();
      expect(screen.queryByText("Pro access has ended.")).toBeNull();
      expect(screen.getByRole("status")).toHaveTextContent(
        "Renews on 2030-01-01.",
      );
    });

    it(`${role} trialing: entitled, current period end`, () => {
      renderPanel({
        role,
        status: SubscriptionStatus.TRIAL,
        end: future,
        grace: null,
        cancel: false,
      });
      expect(screen.getByText("Pro")).toBeTruthy();
      expect(screen.getByText("Current period end")).toBeTruthy();
      expect(screen.queryByText("Pro access has ended.")).toBeNull();
    });

    it(`${role} past_due within grace: keep-access prompt (still entitled)`, () => {
      renderPanel({
        role,
        status: SubscriptionStatus.PAST_DUE,
        end: future,
        grace: graceFuture,
        cancel: false,
      });
      expect(screen.getByRole("alert")).toHaveTextContent("keep Pro access");
      expect(screen.getByText("Pro")).toBeTruthy();
    });

    it(`${role} past_due after grace: still entitled; keep, not restore`, () => {
      renderPanel({
        role,
        status: SubscriptionStatus.PAST_DUE,
        end: future,
        grace: gracePast,
        cancel: false,
      });
      expect(screen.getByRole("alert")).toHaveTextContent("keep Pro access");
      expect(screen.queryByText("Pro access has ended.")).toBeNull();
      expect(screen.getByText("Pro")).toBeTruthy();
    });

    it(`${role} incomplete (stored as PAST_DUE): entitled, incomplete-or-past-due notice`, () => {
      renderPanel({
        role,
        status: SubscriptionStatus.PAST_DUE,
        end: future,
        grace: graceFuture,
        cancel: false,
      });
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Your subscription payment is incomplete or past due.",
      );
      expect(screen.getByText("Pro")).toBeTruthy();
    });

    it(`${role} unpaid (stored as PAST_DUE after grace): still entitled`, () => {
      renderPanel({
        role,
        status: SubscriptionStatus.PAST_DUE,
        end: future,
        grace: gracePast,
        cancel: false,
      });
      expect(screen.getByText("Pro")).toBeTruthy();
      expect(screen.queryByText("Pro access has ended.")).toBeNull();
    });

    it(`${role} canceled-at-period-end (paid): cancel banner while paid-entitled`, () => {
      renderPanel({
        role,
        status: SubscriptionStatus.CANCELLED,
        end: future,
        grace: null,
        cancel: true,
      });
      expect(screen.getByText(/Cancels at period end/)).toBeTruthy();
      expect(
        screen.getByText(
          /Your paid subscription is set to cancel on 2030-01-01/,
        ),
      ).toBeTruthy();
      expect(
        screen.getByText(/Your account role keeps Pro access/),
      ).toBeTruthy();
      expect(screen.queryByText(/You keep Pro access until/)).toBeNull();
      expect(screen.queryByText("Access until")).toBeNull();
      expect(screen.getByText("Current period end")).toBeTruthy();
      expect(screen.getByText("Pro")).toBeTruthy();
    });

    it(`${role} past-due + canceled: no cancel banner`, () => {
      renderPanel({
        role,
        status: SubscriptionStatus.PAST_DUE,
        end: future,
        grace: graceFuture,
        cancel: true,
      });
      expect(screen.queryByText(/Cancels at period end/)).toBeNull();
      expect(screen.getByText("Current period end")).toBeTruthy();
      expect(screen.getByText("Pro")).toBeTruthy();
    });

    it(`${role} expired: complimentary still entitled; no ended banner`, () => {
      renderPanel({
        role,
        status: SubscriptionStatus.EXPIRED,
        end: past,
        grace: null,
        cancel: false,
      });
      expect(screen.queryByText("Pro access has ended.")).toBeNull();
      expect(screen.getByText("Pro")).toBeTruthy();
      expect(screen.getByText("Current period end")).toBeTruthy();
    });

    it(`${role} refund/deletion: expired + cancelAtPeriodEnd, no cancel banner`, () => {
      renderPanel({
        role,
        status: SubscriptionStatus.EXPIRED,
        end: past,
        grace: null,
        cancel: true,
      });
      expect(screen.queryByText(/Cancels at period end/)).toBeNull();
      expect(screen.queryByText("Access until")).toBeNull();
      expect(screen.queryByText("Pro access has ended.")).toBeNull();
      expect(screen.getByText("Pro")).toBeTruthy();
    });

    it(`${role} dispute: expired complimentary still entitled`, () => {
      renderPanel({
        role,
        status: SubscriptionStatus.EXPIRED,
        end: past,
        grace: null,
        cancel: true,
        dispute: true,
      });
      expect(screen.queryByText("Pro access has ended.")).toBeNull();
      expect(screen.queryByText("Pro access revoked")).toBeNull();
      expect(screen.getByText("Billing dispute open")).toBeTruthy();
      expect(screen.getByText("Pro")).toBeTruthy();
    });
  },
);
