import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useSession, signOut } from "next-auth/react";
import { SubscriptionStatus } from "#prisma";
import AgeGate from "@/components/legal/AgeGate";
import CookieNotice from "@/components/legal/CookieNotice";
import UserMenu from "@/components/auth/UserMenu";
import { BillingStatusPanel } from "@/components/billing/BillingStatusPanel";
import FootballNumbersUnavailable from "@/components/FootballNumbersUnavailable";
import EducationalMarketCalculator from "@/components/pro/EducationalMarketCalculator";
import {
  CFB_EDGE_BOARD_PUBLIC_ENABLED,
  FOOTBALL_PUBLIC_NUMBERS_HEADING,
  NFL_EDGE_BOARD_PUBLIC_ENABLED,
  NFL_FAIR_LINES_CERTIFIED_SHA256,
  NFL_UNCERTIFIED_FORECAST_MESSAGE,
} from "@/lib/cfb-edge-board-public";
import { PRICING_PLANS } from "@/lib/config/pricing";
import { MODEL_DATA_UNAVAILABLE_COPY } from "@/lib/model-service-status";
import { ACCOUNT_UNAVAILABLE_COPY } from "@/lib/auth/account-unavailable";
import { EDUCATIONAL_CALCULATOR_DISCLAIMER } from "@/lib/market-calculator";
import { resolveProBodySourceId } from "@/lib/insights/publishing/pro-body-source";
import { SUBSCRIBER_LIFECYCLE_JOURNEYS } from "@/lib/subscriber-lifecycle";
import { AGE_GATE_STORAGE_KEY } from "@/lib/legal/trust-ui";

const webRoot = path.join(__dirname, "../..");

function source(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}

describe("subscriber lifecycle register", () => {
  it("classifies every journey as pass or skipped, never fail", () => {
    expect(SUBSCRIBER_LIFECYCLE_JOURNEYS.length).toBeGreaterThan(10);
    for (const journey of SUBSCRIBER_LIFECYCLE_JOURNEYS) {
      expect(["pass", "skipped"]).toContain(journey.result);
      expect(journey.result).not.toBe("fail");
      if (journey.result === "pass") {
        expect(journey.tests?.length ?? 0).toBeGreaterThan(0);
        for (const rel of journey.tests ?? []) {
          expect(existsSync(path.join(webRoot, rel)), rel).toBe(true);
        }
      }
    }
  });

  it("keeps locked prices, parked football boards, and empty Insights bodies", () => {
    expect(PRICING_PLANS.map((plan) => plan.price)).toEqual([
      "$0",
      "$5.99",
      "$12.99",
      "$116.91",
    ]);
    expect(NFL_EDGE_BOARD_PUBLIC_ENABLED).toBe(false);
    expect(CFB_EDGE_BOARD_PUBLIC_ENABLED).toBe(false);
    expect(FOOTBALL_PUBLIC_NUMBERS_HEADING).toBe("Coming soon");
    expect(NFL_FAIR_LINES_CERTIFIED_SHA256).toBeNull();
    expect(resolveProBodySourceId(undefined, "production")).toBe("none");
  });
});

describe("visitor age notice then cookie notice", () => {
  it("asks for 21+ before cookie notice, then shows the cookie region", async () => {
    window.localStorage.clear();
    const user = userEvent.setup();
    const { rerender } = render(
      <>
        <AgeGate pathname="/" />
        <CookieNotice pathname="/" />
      </>,
    );
    expect(await screen.findByTestId("age-gate")).toBeInTheDocument();
    expect(screen.queryByTestId("cookie-notice")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /i am 21 or older/i }));
    await waitFor(() => {
      expect(screen.queryByTestId("age-gate")).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem(AGE_GATE_STORAGE_KEY)).toBe("yes");
    rerender(
      <>
        <AgeGate pathname="/" />
        <CookieNotice pathname="/" />
      </>,
    );
    expect(await screen.findByTestId("cookie-notice")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument();
  });
});

describe("signed-in free, Pro, cancel, failed payment, sign out", () => {
  it("keeps a free session off Pro calculator routes via the layout wall source", () => {
    const layout = source("app/(pro)/pro/layout.tsx");
    expect(layout).toContain("getProAccessState");
    expect(layout).toContain("/pricing");
  });

  it("exposes Sign Out as a menuitem that returns home", async () => {
    vi.mocked(useSession).mockReturnValue({
      data: {
        user: {
          id: "user-1",
          email: "pat@example.com",
          name: "Pat",
          role: "USER",
        },
      },
      status: "authenticated",
    } as never);
    const user = userEvent.setup();
    render(<UserMenu />);
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    const signOutItem = screen.getByRole("menuitem", { name: "Sign Out" });
    expect(signOutItem.className).toMatch(/min-h-11/);
    await user.click(signOutItem);
    expect(signOut).toHaveBeenCalledWith({ callbackUrl: "/" });
  });

  it("shows the past-due and cancel account screens with existing copy", () => {
    const now = new Date("2026-12-31T12:00:00.000Z");
    const { unmount } = render(
      <BillingStatusPanel
        subscriptionStatus={SubscriptionStatus.PAST_DUE}
        subscriptionPlan="monthly"
        subscriptionEnd={new Date("2030-01-01T00:00:00.000Z")}
        cancelAtPeriodEnd={false}
        billingDisputeOpen={false}
        entitled={false}
        paidEntitled={false}
        now={now}
      />,
    );
    expect(
      screen.getByText("Payment incomplete or past due"),
    ).toBeInTheDocument();
    unmount();
    render(
      <BillingStatusPanel
        subscriptionStatus={SubscriptionStatus.CANCELLED}
        subscriptionPlan="monthly"
        subscriptionEnd={new Date("2030-01-01T00:00:00.000Z")}
        cancelAtPeriodEnd={true}
        billingDisputeOpen={false}
        entitled={true}
        paidEntitled={true}
        now={now}
      />,
    );
    expect(screen.getByText("Cancels at period end")).toBeInTheDocument();
  });
});

describe("offline database and model service", () => {
  it("uses honest unavailable copy and never paints an uncertified forecast", () => {
    expect(ACCOUNT_UNAVAILABLE_COPY).toBe(
      "Account service is temporarily unavailable. Please try again later.",
    );
    expect(MODEL_DATA_UNAVAILABLE_COPY).toBe(
      "Model data temporarily unavailable.",
    );
    render(<FootballNumbersUnavailable sport="nfl" title="NFL Fair Lines" />);
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
    expect(screen.queryByText(/PLAY/i)).not.toBeInTheDocument();
    expect(source("lib/auth/pro.ts")).toContain('return "forbidden"');
    expect(NFL_UNCERTIFIED_FORECAST_MESSAGE).toContain("withheld");
  });

  it("keeps the educational calculator from claiming a live quote", () => {
    render(<EducationalMarketCalculator />);
    expect(
      screen.getByText(EDUCATIONAL_CALCULATOR_DISCLAIMER),
    ).toBeInTheDocument();
  });
});

describe("P14 cookie and destructive-stub defenses", () => {
  it("pins SameSite=lax on Auth.js cookies", () => {
    const config = source("lib/auth/config.ts");
    expect(config).toMatch(/sameSite:\s*"lax"/);
    expect(config).toContain("httpOnly: true");
  });

  it("keeps export/delete fulfillment disabled", () => {
    const route = source("app/api/account/data-request/route.ts");
    expect(route).toContain("Fulfillment is not implemented in this draft.");
    expect(route).toContain("requireDeleteReauth");
    expect(route).toContain("isSameOriginBrowserRequest");
    expect(route).toContain("takeDeleteReauthAttempt");
    expect(route).not.toMatch(/prisma\.user\.delete/);
    const origin = source("lib/auth/same-origin.ts");
    expect(origin).not.toMatch(/x-forwarded-host|headers\.get\("host"\)/i);
  });

  it("keeps age-gate and cookie OK at 44px touch targets", () => {
    expect(source("components/legal/AgeGate.tsx")).toContain("min-h-11");
    expect(source("components/legal/CookieNotice.tsx")).toContain("min-h-11");
  });
});
