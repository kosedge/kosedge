// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

vi.mock("server-only", () => ({}));
const { fetchRosters } = vi.hoisted(() => ({ fetchRosters: vi.fn() }));
vi.mock("@/lib/nfl-public-intel", () => ({
  fetchNflPublicRosters: fetchRosters,
}));

import PublicNflDataPreview from "@/components/PublicNflDataPreview";
import InsightsHeader from "@/components/insights/InsightsHeader";

describe("public freshness", () => {
  beforeEach(() => {
    cleanup();
    fetchRosters.mockReset();
  });

  it("shows public roster and injury data with separate source times", async () => {
    fetchRosters.mockResolvedValue({
      season: 2026,
      week: 17,
      as_of: "2027-01-01T17:04:03.000Z",
      injury_as_of: null,
      rows: [
        {
          team: "BUF",
          player_id: "1",
          player_name: "Test Player",
          position: "QB",
          injury: "Knee",
          report_status: "Questionable",
        },
      ],
    });
    render(await PublicNflDataPreview());
    expect(screen.getByText(/Public data · 2026/)).toHaveTextContent("Week 17");
    expect(screen.getAllByText("Test Player")).toHaveLength(2);
    expect(screen.getByText("Questionable · Knee")).toBeInTheDocument();
    expect(screen.getByText(/Roster source file updated/)).toHaveTextContent(
      "Jan 1, 2027, 12:04 PM EST",
    );
    expect(
      screen.getByText("Injury file update time unavailable"),
    ).toBeInTheDocument();
  });

  it("reports partial and total data failures", async () => {
    fetchRosters.mockResolvedValueOnce({
      season: 2026,
      week: 17,
      as_of: null,
      injuries_error: "Live NFL injury data is temporarily unavailable.",
      rows: [{ team: "BUF", player_name: "Test Player" }],
    });
    render(await PublicNflDataPreview());
    expect(
      screen.getByText("Live NFL injury data is temporarily unavailable."),
    ).toBeInTheDocument();
    cleanup();

    fetchRosters.mockRejectedValueOnce(new Error("offline"));
    render(await PublicNflDataPreview());
    expect(
      screen.getByText(
        "NFL roster and injury data is temporarily unavailable.",
      ),
    ).toBeInTheDocument();
  });

  it("labels fallback desk notes as archived", () => {
    render(<InsightsHeader active="this-week" archived />);
    expect(
      screen.getByRole("heading", { name: "Archived desk notes" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("This Week")).not.toBeInTheDocument();
    cleanup();
    render(<InsightsHeader active="this-week" />);
    expect(
      screen.getByRole("heading", { name: "This Week" }),
    ).toBeInTheDocument();
  });
});
