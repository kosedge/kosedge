import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: ReactNode;
    href: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/nfl-intel", () => ({
  formatIntelValueWithRank: (value: unknown, rank?: number) =>
    `${String(value ?? "—")}${typeof rank === "number" ? ` (${rank})` : ""}`,
  formatTeamRecordWithRank: (
    row: Record<string, unknown> | undefined,
    rank?: number,
  ) => {
    if (!row) return "—";
    const wins = Number(row.wins ?? Number.NaN);
    const losses = Number(row.losses ?? Number.NaN);
    const ties = Number(row.ties ?? 0);
    if (!Number.isFinite(wins) || !Number.isFinite(losses)) return "—";
    const base = ties > 0 ? `${wins}-${losses}-${ties}` : `${wins}-${losses}`;
    return typeof rank === "number" ? `${base} (${rank})` : base;
  },
  fetchNflIntel: vi.fn(),
  groupStandingsRows: (rows: unknown[]) => {
    const typedRows = rows as Array<Record<string, unknown>>;
    return [
      {
        conference: "AFC",
        division: "East",
        rows: typedRows.filter(
          (row) => row.conference === "AFC" && row.division === "East",
        ),
      },
      {
        conference: "NFC",
        division: "West",
        rows: typedRows.filter(
          (row) => row.conference === "NFC" && row.division === "West",
        ),
      },
    ];
  },
}));

import NflIntelTablePage from "@/components/pro/NflIntelTablePage";
import { fetchNflIntel } from "@/lib/nfl-intel";

afterEach(() => {
  vi.useRealTimers();
});

describe("NflIntelTablePage", () => {
  it("renders fallback guidance when latest period is used", async () => {
    vi.mocked(fetchNflIntel).mockResolvedValue({
      season: 2025,
      week: 22,
      team: null,
      count: 3,
      rows: [
        {
          team: "SEA",
          wins: 10,
          losses: 7,
          ties: 0,
          win_pct: 0.625,
          point_diff: 35,
          conference: "NFC",
          division: "West",
        },
        {
          team: "MIA",
          wins: 11,
          losses: 6,
          ties: 0,
          win_pct: 0.688,
          point_diff: 40,
          conference: "AFC",
          division: "East",
        },
        {
          team: "BUF",
          wins: 13,
          losses: 4,
          ties: 0,
          win_pct: 0.812,
          point_diff: 70,
          conference: "AFC",
          division: "East",
        },
      ],
      selection: {
        fallback_applied: true,
        latest_available: {
          season: 2025,
          week: 22,
          row_count: 320,
          team_count: 32,
        },
      },
    });

    const page = await NflIntelTablePage({
      endpoint: "standings",
      title: "NFL Team Intel · Standings",
      description: "Derived weekly standings",
      emptyHint: "No data",
      columns: [
        { key: "team", label: "Team" },
        { key: "record", label: "Record" },
      ],
    });

    render(page);

    expect(
      screen.getByText(
        "ARCHIVE · showing 2025 finals (as-of) — not 2026 current",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Season 2025 · finals/)).toBeInTheDocument();
    expect(screen.queryByText(/W22/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Week 18/)).not.toBeInTheDocument();
    expect(screen.getByTestId("nfl-truth-state")).toHaveTextContent("ARCHIVE");
    expect(screen.getByText("AFC · East")).toBeInTheDocument();
    expect(screen.getByText("NFC · West")).toBeInTheDocument();
    expect(screen.getByText("BUF")).toBeInTheDocument();
    expect(screen.getByText("13-4 (1)")).toBeInTheDocument();
  });

  it("does not present 2026 Week 18 as current in August", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-12T16:00:00Z"));
    vi.mocked(fetchNflIntel).mockResolvedValue({
      season: 2026,
      week: 18,
      team: null,
      count: 1,
      rows: [{ team: "LAR", position: "QB", player_name: "Stafford" }],
      selection: {
        fallback_applied: true,
        latest_available: { season: 2026, week: 18, row_count: 1 },
      },
    });

    const page = await NflIntelTablePage({
      endpoint: "depth-charts",
      title: "NFL Depth Charts",
      description: "Depth",
      emptyHint: "No data",
      sourceHonesty:
        "Source: packaged / model depth chart — not live Club Desk.",
      sourceHonestyTestId: "nfl-depth-source-stamp",
      campHref: "/pro/nfl/club",
      columns: [
        { key: "team", label: "Team" },
        { key: "player_name", label: "Player" },
      ],
    });

    render(page);

    expect(
      screen.getAllByText(/Season 2026 · Preseason/).length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId("nfl-truth-state")).toHaveTextContent(
      "PRESEASON",
    );
    expect(screen.queryByText(/Week 18/)).not.toBeInTheDocument();
    expect(screen.queryByText(/2026 W18/)).not.toBeInTheDocument();
    expect(screen.getByTestId("nfl-depth-source-stamp")).toHaveTextContent(
      /not live Club Desk/i,
    );
    expect(screen.getByTestId("nfl-depth-source-stamp")).toHaveTextContent(
      /As-of: Season 2026 · Preseason/i,
    );
    expect(screen.getByRole("link", { name: "Club Desk" })).toHaveAttribute(
      "href",
      "/pro/nfl/club",
    );
    expect(screen.getByText("Stafford")).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("renders open_competition depth_slot as Open competition", async () => {
    vi.mocked(fetchNflIntel).mockResolvedValue({
      season: 2026,
      week: 1,
      team: "ATL",
      count: 2,
      rows: [
        {
          team: "ATL",
          position: "QB",
          player_name: "Tua Tagovailoa",
          depth_slot: "open_competition",
          depth_order: 1,
        },
        {
          team: "ATL",
          position: "QB",
          player_name: "Michael Penix Jr.",
          depth_slot: "open_competition",
          depth_order: 2,
        },
      ],
      selection: {
        fallback_applied: false,
        latest_available: { season: 2026, week: 1, row_count: 2 },
      },
    });

    const page = await NflIntelTablePage({
      endpoint: "rosters",
      title: "NFL Team Intel · Rosters",
      description: "Roster hierarchy",
      emptyHint: "No data",
      columns: [
        { key: "player_name", label: "Player" },
        { key: "depth_slot", label: "Role" },
      ],
    });

    render(page);

    expect(screen.getAllByText("Open competition")).toHaveLength(2);
    expect(screen.queryByText(/open_competition/)).not.toBeInTheDocument();
    for (const cell of screen.getAllByTestId("intel-depth-slot")) {
      expect(cell.textContent).toBe("Open competition");
    }
  });
  describe("public nflverse source", () => {
    const rosterColumns = [
      { key: "team", label: "Team" },
      { key: "position", label: "Pos" },
      { key: "player_name", label: "Player" },
      { key: "depth_slot", label: "Role" },
      { key: "depth_order", label: "Order" },
      { key: "role_confidence", label: "Confidence" },
    ];
    const renderRosters = async (source_label?: string) => {
      vi.mocked(fetchNflIntel).mockResolvedValue({
        season: 2026,
        week: 17,
        team: "BUF",
        count: 1,
        rows: [
          {
            team: "BUF",
            position: "QB",
            player_name: "Josh Allen",
            depth_slot: "QB",
            depth_order: null,
            role_confidence: source_label ? null : "high",
            status: "ACT",
          },
        ],
        source_label,
      });
      render(
        await NflIntelTablePage({
          endpoint: "rosters",
          title: "NFL Team Intel · Rosters",
          description:
            "Team roster context with inferred role hierarchy and current injury status.",
          emptyHint: "No data",
          columns: rosterColumns,
        }),
      );
    };

    it("uses neutral copy, hides model role columns and credits nflverse", async () => {
      await renderRosters("nflverse public rosters");
      expect(
        screen.getByText("NFL roster and latest available injury report."),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/inferred role hierarchy/i),
      ).not.toBeInTheDocument();
      expect(
        screen.getAllByRole("columnheader").map((header) => header.textContent),
      ).toEqual(["Team", "Pos", "Player", "Roster status"]);
      expect(screen.getByText("ACT")).toBeInTheDocument();
      expect(
        screen.getByRole("link", {
          name: "Roster & injury data: nflverse (CC-BY 4.0)",
        }),
      ).toHaveAttribute("href", "https://github.com/nflverse/nflverse-data");
    });

    it("keeps the original roster presentation for the model service", async () => {
      await renderRosters();
      expect(screen.getByText(/inferred role hierarchy/i)).toBeInTheDocument();
      expect(
        screen.getByRole("columnheader", { name: "Confidence" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("nflverse-attribution"),
      ).not.toBeInTheDocument();
    });

    it("credits nflverse on public injury data", async () => {
      vi.mocked(fetchNflIntel).mockResolvedValue({
        season: 2026,
        week: 17,
        team: "BUF",
        count: 1,
        rows: [{ team: "BUF", player_name: "Josh Allen" }],
        source_label: "nflverse public injuries",
      });
      render(
        await NflIntelTablePage({
          endpoint: "injuries",
          title: "Injuries",
          description: "Weekly injury designations.",
          emptyHint: "No data",
          columns: [{ key: "player_name", label: "Player" }],
        }),
      );
      expect(
        screen.getByRole("link", {
          name: "Roster & injury data: nflverse (CC-BY 4.0)",
        }),
      ).toHaveAttribute("href", "https://github.com/nflverse/nflverse-data");
    });
  });
  it("shows separate source times and an unavailable notice for public roster injuries", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-02T12:00:00Z"));
    vi.mocked(fetchNflIntel).mockResolvedValue({
      season: 2026,
      week: 17,
      team: null,
      count: 1,
      rows: [{ player_name: "Josh Allen" }],
      source_label: "nflverse public rosters",
      as_of: "2027-01-01T17:04:03.000Z",
      injury_as_of: null,
      injuries_error: "Live NFL injury data is temporarily unavailable.",
    });
    render(
      await NflIntelTablePage({
        endpoint: "rosters",
        title: "Rosters",
        description: "Roster",
        emptyHint: "No data",
        columns: [{ key: "player_name", label: "Player" }],
      }),
    );
    expect(screen.getByTestId("nfl-public-data-state")).toHaveTextContent(
      "Public data · 2026 Week 17",
    );
    expect(screen.queryByText(/ARCHIVE|PRESEASON/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Source file updated .*Jan 1, 2027.*12:04 PM EST/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Injury file update time unavailable/),
    ).toBeInTheDocument();
    expect(screen.getByTestId("nfl-injuries-unavailable")).toHaveTextContent(
      "Live NFL injury data is temporarily unavailable.",
    );
  });

  it("retains archive labels for completed seasons and shows missing source time", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-02T12:00:00Z"));
    vi.mocked(fetchNflIntel).mockResolvedValue({
      season: 2025,
      week: 17,
      team: null,
      count: 1,
      rows: [{ player_name: "Josh Allen" }],
      source_label: "nflverse public injuries",
      as_of: null,
    });
    render(
      await NflIntelTablePage({
        endpoint: "injuries",
        title: "Injuries",
        description: "Injuries",
        emptyHint: "No data",
        columns: [{ key: "player_name", label: "Player" }],
      }),
    );
    expect(screen.getByTestId("nfl-truth-state")).toHaveTextContent("ARCHIVE");
    expect(
      screen.getByText(/Source file update time unavailable/),
    ).toBeInTheDocument();
  });

  it("shows playoff-week public data with a neutral label", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-12T12:00:00Z"));
    vi.mocked(fetchNflIntel).mockResolvedValue({
      season: 2026,
      week: 19,
      team: null,
      count: 1,
      rows: [{ player_name: "Josh Allen" }],
      source_label: "nflverse public rosters",
      as_of: "2027-01-12T10:00:00Z",
      injury_as_of: "2027-01-12T09:00:00Z",
    });
    render(
      await NflIntelTablePage({
        endpoint: "rosters",
        title: "Rosters",
        description: "Roster",
        emptyHint: "No data",
        columns: [{ key: "player_name", label: "Player" }],
      }),
    );
    expect(screen.getByTestId("nfl-public-data-state")).toHaveTextContent(
      "Public data · 2026 Week 19",
    );
    expect(
      screen.getByText(/Injury file updated .*Jan 12, 2027.*4:00 AM EST/),
    ).toBeInTheDocument();
  });
});
