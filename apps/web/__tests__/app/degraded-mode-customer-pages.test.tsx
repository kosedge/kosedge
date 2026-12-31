import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import { MODEL_DATA_UNAVAILABLE_COPY } from "@/lib/model-service-status";
import { SUBSCRIPTION_FEATURES } from "@/lib/config/subscription-value";
import { KeiLinesTable } from "@/app/(pro)/pro/kei-lines/[sport]/KeiLinesTable";
import { NcaamKeiLinesClient } from "@/app/(pro)/pro/kei-lines/[sport]/NcaamKeiLinesClient";
import OddsCompareBoard from "@/components/OddsCompareBoard";

const unreachableBoard = {
  gameDate: "2026-12-31",
  modelVersion: "",
  workerBuildId: "build-should-not-render",
  count: 0,
  lines: [],
  slateStatus: "upstream_error",
  error: "MODEL_SERVICE_URL is not configured.",
};

vi.mock("@/lib/nba-fair-lines", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/nba-fair-lines")>();
  return {
    ...actual,
    fetchNbaFairLines: vi.fn(),
  };
});
vi.mock("@/lib/wnba-fair-lines", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/wnba-fair-lines")>();
  return {
    ...actual,
    fetchWnbaFairLines: vi.fn(),
  };
});
vi.mock("@/lib/mlb-fair-lines", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mlb-fair-lines")>();
  return {
    ...actual,
    fetchMlbFairLines: vi.fn(),
  };
});
vi.mock("@/lib/nhl-fair-lines", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/nhl-fair-lines")>();
  return {
    ...actual,
    fetchNhlFairLines: vi.fn(),
  };
});

import { fetchNbaFairLines } from "@/lib/nba-fair-lines";
import { fetchWnbaFairLines } from "@/lib/wnba-fair-lines";
import { fetchMlbFairLines } from "@/lib/mlb-fair-lines";
import { fetchNhlFairLines } from "@/lib/nhl-fair-lines";

const INTERNAL_LEAK =
  /data\/processed|kei_lines_\*|workerBuildId|build-should-not-render|postgres(ql)?:\/\/|ECONNREFUSED|prisma|stack|INTERNAL_API_SECRET|MODEL_SERVICE_URL/i;

describe("degraded-mode customer pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchNbaFairLines).mockResolvedValue(unreachableBoard);
    vi.mocked(fetchWnbaFairLines).mockResolvedValue(unreachableBoard);
    vi.mocked(fetchMlbFairLines).mockResolvedValue(unreachableBoard as never);
    vi.mocked(fetchNhlFairLines).mockResolvedValue(unreachableBoard);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps the public KEI comparison row Included (entitlement, not a live-service claim)", () => {
    const kei = SUBSCRIPTION_FEATURES.find((f) => f.id === "kei-lines");
    expect(kei?.pro).toBe("included");
    expect(kei?.availability).toBe("live");
  });

  it("NBA KEI desk shows an honest unavailable banner and no fake or internal numbers", async () => {
    const { default: Page } =
      await import("@/app/(pro)/pro/nba/fair-lines/page");
    const el = await Page({ searchParams: Promise.resolve({}) });
    const { container } = render(el);
    expect(screen.getByTestId("model-unavailable")).toHaveTextContent(
      MODEL_DATA_UNAVAILABLE_COPY,
    );
    expect(container.textContent).not.toMatch(INTERNAL_LEAK);
    expect(container.textContent).not.toMatch(/slate:\s*upstream_error/i);
    expect(fetchNbaFairLines).toHaveBeenCalledOnce();
  });

  it("WNBA KEI desk shows an honest unavailable banner and no internal build id", async () => {
    const { default: Page } =
      await import("@/app/(pro)/pro/wnba/fair-lines/page");
    const el = await Page({ searchParams: Promise.resolve({}) });
    const { container } = render(el);
    expect(screen.getByTestId("model-unavailable")).toHaveTextContent(
      MODEL_DATA_UNAVAILABLE_COPY,
    );
    expect(container.textContent).not.toMatch(INTERNAL_LEAK);
  });

  it("MLB KEI desk shows an honest unavailable banner when the model is down", async () => {
    const { default: Page } =
      await import("@/app/(pro)/pro/mlb/fair-lines/page");
    const el = await Page({ searchParams: Promise.resolve({}) });
    const { container } = render(el);
    expect(screen.getByTestId("model-unavailable")).toHaveTextContent(
      MODEL_DATA_UNAVAILABLE_COPY,
    );
    expect(container.textContent).not.toMatch(INTERNAL_LEAK);
  });

  it("NHL KEI desk shows an honest unavailable banner (dedicated page, no file fallback)", async () => {
    const { default: Page } =
      await import("@/app/(pro)/pro/nhl/fair-lines/page");
    const el = await Page({ searchParams: Promise.resolve({}) });
    const { container } = render(el);
    expect(screen.getByTestId("model-unavailable")).toHaveTextContent(
      MODEL_DATA_UNAVAILABLE_COPY,
    );
    expect(container.textContent).not.toMatch(INTERNAL_LEAK);
    expect(container.textContent).not.toMatch(/pipeline export/i);
    expect(container.textContent).toMatch(/puck line and total/i);
    expect(container.textContent).not.toMatch(/moneyline, puck line/i);
    expect(container.textContent).not.toMatch(/Home cover/);
    expect(container.textContent).not.toMatch(/simulation-backed/i);
  });

  it("CBB KEI empty table does not leak pipeline paths", () => {
    const { container } = render(
      <KeiLinesTable games={[]} sportName="College Basketball" />,
    );
    expect(screen.getByTestId("kei-lines-empty")).toBeInTheDocument();
    expect(container.textContent).toMatch(/do not invent numbers/i);
    expect(container.textContent).not.toMatch(INTERNAL_LEAK);
    expect(container.textContent).not.toMatch(/pipeline export/i);
  });

  it("live CBB desk empty copy does not leak a pipeline path", () => {
    const { container } = render(
      <NcaamKeiLinesClient games={[]} sportName="College Basketball" />,
    );
    expect(container.textContent).toMatch(
      /No KEI lines for College Basketball yet\. Lines appear when the board is published\. We do not invent numbers\./,
    );
    expect(container.textContent).not.toMatch(INTERNAL_LEAK);
    expect(container.textContent).not.toMatch(/pipeline export/i);
  });

  it("does not render stale KEI rows as current when the model returns an error", async () => {
    vi.mocked(fetchNbaFairLines).mockResolvedValue({
      ...unreachableBoard,
      lines: [
        {
          gameId: "stale-1",
          gameDate: "2024-01-01",
          startTime: null,
          homeTeam: "Sample Home",
          awayTeam: "Sample Away",
          homeWinProb: 0.55,
          fairHomeMl: -120,
          fairAwayMl: 100,
          totalMean: 220,
          fairTotal: 220,
          fairSpreadHome: -3.5,
          homeCoverProb: 0.5,
          marginMean: 3,
          projectedAt: null,
          modelVersion: "stale",
          workerBuildId: "build-should-not-render",
        },
      ],
      count: 1,
    });
    const { default: Page } =
      await import("@/app/(pro)/pro/nba/fair-lines/page");
    const el = await Page({ searchParams: Promise.resolve({}) });
    const { container } = render(el);
    expect(screen.getByTestId("model-unavailable")).toBeInTheDocument();
    expect(container.textContent).not.toContain("Sample Home");
    expect(container.textContent).not.toContain("-3.5");
    expect(container.textContent).not.toMatch(INTERNAL_LEAK);
  });

  it("Compare Odds error state is generic and does not hang on a spinner", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({ error: "Odds temporarily unavailable." }),
      }),
    );
    render(<OddsCompareBoard sportKey="nba" sportName="NBA" />);
    expect(await screen.findByTestId("odds-compare-error")).toHaveTextContent(
      /temporarily unavailable/i,
    );
    expect(
      screen.queryByTestId("odds-compare-loading"),
    ).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("Compare Odds labels a stale snapshot instead of presenting it as live", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          rows: [
            {
              id: "g1",
              game: "Sample Away @ Sample Home",
              time: "7:00 PM ET",
              spread: {},
              moneyline: {},
              total: {},
            },
          ],
          books: [],
          asOf: "2026-12-30T00:00:00.000Z",
          bookAsOf: [],
          stale: true,
        }),
      }),
    );
    render(<OddsCompareBoard sportKey="nba" sportName="NBA" />);
    expect(await screen.findByTestId("odds-compare-stale")).toHaveTextContent(
      /Last good snapshot/i,
    );
    expect(screen.getByTestId("odds-compare-stale")).toHaveTextContent(
      /As-of stamps above/i,
    );
    vi.unstubAllGlobals();
  });

  it("hub sport page redirects model-backed KEI to dedicated fair-lines desks", () => {
    const page = readFileSync(
      path.join(process.cwd(), "app/(pro)/pro/kei-lines/[sport]/page.tsx"),
      "utf8",
    );
    expect(page).toContain('redirect("/pro/nba/fair-lines")');
    expect(page).toContain('redirect("/pro/nhl/fair-lines")');
    expect(page).toContain('redirect("/pro/mlb/fair-lines")');
    expect(page).toContain('redirect("/pro/wnba/fair-lines")');
    expect(page).not.toContain("data/processed");
  });
});
