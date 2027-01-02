import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ProDashboardHome from "@/components/pro/dashboard/ProDashboardHome";
import { getAllSportBoardStatuses } from "@/lib/pro/board-status";
import { PRO_BILLING_HREF } from "@/lib/pro/billing-href";
import { FOOTBALL_PUBLIC_NUMBERS_HEADING } from "@/lib/cfb-edge-board-public";
import type { UserPreferenceRecord } from "@/lib/preferences";

const publicFlags = vi.hoisted(() => ({ nfl: false, cfb: false }));

vi.mock("@/lib/cfb-edge-board-public", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/cfb-edge-board-public")>();
  return {
    ...actual,
    isFootballPublicFlagOff(sport: string) {
      const key = String(sport).toLowerCase();
      if (key === "nfl") return publicFlags.nfl !== true;
      if (key === "cfb") return publicFlags.cfb !== true;
      return false;
    },
  };
});

const boards = getAllSportBoardStatuses();

const prefs = (
  partial: Partial<UserPreferenceRecord> = {},
): UserPreferenceRecord => ({
  userId: "user-1",
  sports: ["nba"],
  oddsFormat: "american",
  timezone: "America/New_York",
  onboardingCompletedAt: "2026-12-31T00:00:00.000Z",
  updatedAt: "2026-12-31T00:00:00.000Z",
  ...partial,
});

describe("ProDashboardHome", () => {
  beforeEach(() => {
    publicFlags.nfl = false;
    publicFlags.cfb = false;
  });

  it("shows first-run setup when onboarding is incomplete", () => {
    render(
      <ProDashboardHome preferences={null} insights={[]} boards={boards} />,
    );
    expect(screen.getByTestId("pro-first-run")).toHaveTextContent(
      "Finish setup",
    );
    expect(
      screen.getByRole("link", { name: /Start onboarding/i }),
    ).toHaveAttribute("href", "/pro/onboarding");
    expect(screen.getByTestId("pro-sports-empty")).toBeInTheDocument();
  });

  it("renders selected sports, honest Coming Soon, and account links", () => {
    render(
      <ProDashboardHome
        preferences={prefs({ sports: ["nba", "nfl"] })}
        insights={[
          {
            slug: "threshold-discipline",
            title: "Threshold Discipline",
            kind: "doctrine",
            updatedAt: "2026-08-01",
            href: "/insights/doctrine/threshold-discipline",
            sports: [],
            bottomLine: "Do not chase a worse number.",
          },
        ]}
        boards={boards}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Your desk" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "NBA" })).toHaveAttribute(
      "href",
      "/pro/nba/overview",
    );
    expect(screen.getByTestId("board-status-nfl")).toHaveTextContent(
      "Coming Soon",
    );
    expect(screen.getByTestId("board-status-nba")).toHaveTextContent(
      "Research desk",
    );
    expect(
      screen.getByRole("link", { name: "Threshold Discipline" }),
    ).toHaveAttribute("href", "/insights/doctrine/threshold-discipline");
    expect(screen.getByRole("link", { name: /Billing/i })).toHaveAttribute(
      "href",
      PRO_BILLING_HREF,
    );
    expect(screen.queryByText(/ATS|ROI|\+\d+u/i)).not.toBeInTheDocument();
  });

  it("labels Open NFL overview Coming soon while the public flag is false", () => {
    render(
      <ProDashboardHome
        preferences={prefs({ sports: ["nfl"] })}
        insights={[]}
        boards={boards}
      />,
    );
    expect(
      screen.getByRole("link", {
        name: `Open NFL overview ${FOOTBALL_PUBLIC_NUMBERS_HEADING}`,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /^Open NFL overview$/ }),
    ).not.toBeInTheDocument();
  });

  it("does not label Open NFL overview Coming soon when the public flag is true", () => {
    publicFlags.nfl = true;
    render(
      <ProDashboardHome
        preferences={prefs({ sports: ["nfl"] })}
        insights={[]}
        boards={boards}
      />,
    );
    expect(
      screen.getByRole("link", { name: "Open NFL overview" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", {
        name: `Open NFL overview ${FOOTBALL_PUBLIC_NUMBERS_HEADING}`,
      }),
    ).not.toBeInTheDocument();
  });

  it("uses an honest empty Insights state", () => {
    render(
      <ProDashboardHome preferences={prefs()} insights={[]} boards={boards} />,
    );
    expect(screen.getByTestId("pro-insights-empty")).toHaveTextContent(
      "Nothing is invented",
    );
  });
});
