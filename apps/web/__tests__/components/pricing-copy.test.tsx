import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ProPricing from "@/components/ProPricing";
import { getPublicPlans } from "@/lib/billing/plans";
import ProWelcomeHub from "@/components/ProWelcomeHub";
import {
  MONTHLY_PLAN,
  PRO_PLAN_FEATURES,
  WEEKLY_PLAN,
  YEARLY_PLAN,
} from "@/lib/config/pricing";
import { SAMPLE_DATA_DISCLAIMER } from "@/lib/config/subscription-value";

const COMING_SOON_OR_OVERCLAIM = [
  /season engine/i,
  /survivor/i,
  /fantasy/i,
  /project-game/i,
  /full insights/i,
  /live desk/i,
  /model vs kei/i,
];

describe("pricing copy describes only what works today", () => {
  it("pins the Pro feature list", () => {
    expect([...PRO_PLAN_FEATURES]).toEqual([
      "Educational odds calculator for spread, total, and moneyline; remembers your last inputs in this browser",
      "Billing and account pages, including subscription status",
      "Insights summaries and the Insights Doctrine",
      "Edge boards and sport hubs that are published today (some show sample or pending data)",
      "Model transparency page",
    ]);
  });

  it("does not list Coming-soon features or claim Full Insights / live desk", () => {
    render(<ProPricing />);
    const text = document.body.textContent ?? "";
    for (const pattern of COMING_SOON_OR_OVERCLAIM) {
      expect(text).not.toMatch(pattern);
    }
    for (const item of PRO_PLAN_FEATURES) {
      expect(screen.getByText(item)).toBeInTheDocument();
    }
    expect(
      screen.getByText(/Pro adds the educational odds calculator/i),
    ).toBeInTheDocument();
  });

  it("pins the display descriptions shown on the plan cards", () => {
    const plans = getPublicPlans();
    expect(plans.find((p) => p.id === "weekly")?.description).toBe(
      "Pro access for a short look. Cancel anytime.",
    );
    expect(plans.find((p) => p.id === "monthly")?.description).toBe(
      "Monthly Pro access.",
    );
    render(<ProPricing plans={plans} />);
    expect(
      screen.getByText("Pro access for a short look. Cancel anytime."),
    ).toBeInTheDocument();
    expect(screen.getByText("Monthly Pro access.")).toBeInTheDocument();
    expect(document.body.textContent ?? "").not.toMatch(
      /Full Pro desk|ongoing season desk/,
    );
  });

  it("keeps prices unchanged", () => {
    expect(WEEKLY_PLAN.price).toBe("$5.99");
    expect(MONTHLY_PLAN.price).toBe("$12.99");
    expect(YEARLY_PLAN.price).toBe("$116.91");
  });
});

describe("welcome hub copy", () => {
  it("labels Top Edge and Highlighted Games as sample data", () => {
    render(<ProWelcomeHub />);
    expect(screen.getByTestId("welcome-top-edge-sample")).toHaveTextContent(
      SAMPLE_DATA_DISCLAIMER,
    );
    expect(screen.getByTestId("welcome-highlighted-sample")).toHaveTextContent(
      SAMPLE_DATA_DISCLAIMER,
    );
  });

  it("uses plain tagline and Props Center copy without edge or live claims", () => {
    render(<ProWelcomeHub />);
    const text = document.body.textContent ?? "";
    expect(text).toContain(
      "Educational tools, Insights summaries, and sport boards",
    );
    expect(text).not.toMatch(/Beat the Number|with real Edge/);
    expect(text).toContain("Links to player props pages by sport.");
    expect(text).not.toMatch(/season desk is live/);
  });

  it("does not say NFL is live and marks CLV Tracker as coming soon", () => {
    render(<ProWelcomeHub />);
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/REG live/);
    expect(text).toContain(
      "NFL pages (Edge Board, Survivor, Fantasy, Season Model) are coming soon and are not live yet.",
    );
    expect(text).toContain("Coming soon. CLV Tracker is not available yet.");
    expect(text).not.toMatch(/\+EV at close/);
  });
});
