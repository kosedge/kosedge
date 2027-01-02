import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ProDashboardHome from "@/components/pro/dashboard/ProDashboardHome";
import { getAllSportBoardStatuses } from "@/lib/pro/board-status";
import { PRO_BILLING_HREF } from "@/lib/pro/billing-href";
import type { UserPreferenceRecord } from "@/lib/preferences";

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

  it("uses an honest empty Insights state", () => {
    render(
      <ProDashboardHome preferences={prefs()} insights={[]} boards={boards} />,
    );
    expect(screen.getByTestId("pro-insights-empty")).toHaveTextContent(
      "Nothing is invented",
    );
  });
});
