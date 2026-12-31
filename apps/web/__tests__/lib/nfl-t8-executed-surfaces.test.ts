/**
 * T8 EXECUTED vs DECLARED. Invokes real Next handlers/pages (or lib
 * functions) for every surface that has one. Metadata PASS is not this count.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(async () => null),
}));
vi.mock("@/lib/db", () => ({
  prisma: { user: { findUnique: vi.fn() } },
}));
vi.mock("@/lib/auth/pro", () => ({
  getProAccessState: vi.fn(async () => "authorized"),
  isOpenAccessPreviewEnabled: () => false,
}));
vi.mock("@/lib/auth/internal-secret", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/auth/internal-secret")>();
  return {
    ...actual,
    gateEntitledOrInternalSecret: vi.fn(async () => null),
  };
});
vi.mock("@/lib/auth/staff", () => ({
  getStaffAccessState: vi.fn(async () => "unauthorized"),
}));
vi.mock("@/lib/auth/cron-secret", () => ({
  authorizeCron: () => false,
}));
vi.mock("@/lib/preferences", () => ({
  getPreferenceStore: () => ({
    get: async () => ({ sports: [] }),
  }),
}));
vi.mock("@/lib/nfl-intel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/nfl-intel")>();
  return {
    ...actual,
    fetchNflIntel: vi.fn(async () => ({
      season: 2024,
      week: 1,
      team: null,
      count: 0,
      rows: [],
    })),
  };
});

import { GET as getLineCurve } from "@/app/api/line-curve/route";
import { POST as postLineCurveOptimize } from "@/app/api/line-curve/optimize/route";
import { GET as getNflStatus } from "@/app/api/nfl/season-engine/status/route";
import { GET as getNflTruePr } from "@/app/api/nfl/season-engine/true-pr/route";
import { GET as getNflGameBoxes } from "@/app/api/nfl/season-engine/game-boxes/route";
import { POST as postNflSurvivor } from "@/app/api/nfl/season-engine/survivor/route";
import { POST as postNflSurvivorPlan } from "@/app/api/nfl/season-engine/survivor/plan/route";
import { POST as postNflSurvivorSuggest } from "@/app/api/nfl/season-engine/survivor/suggest-paths/route";
import { GET as getCfbStatus } from "@/app/api/cfb/season-engine/status/route";
import { POST as postCfbProjectGame } from "@/app/api/cfb/season-engine/project-game/route";
import { POST as postCfbSimulate } from "@/app/api/cfb/season-engine/simulate/route";
import { GET as getCfbPerformance } from "@/app/api/cfb/season-engine/performance/route";
import { GET as getCronWarm } from "@/app/api/cron/warm-page-data/route";
import { GET as getCronDesk } from "@/app/api/cron/desk-record-refresh/route";
import { GET as getNflFairLines } from "@/app/api/nfl/fair-lines/route";
import { GET as getCfbFairLines } from "@/app/api/cfb/fair-lines/route";
import { GET as getNcaafFairLines } from "@/app/api/ncaaf/fair-lines/route";
import { GET as getNflEdgesDesk } from "@/app/api/nfl/edges-desk/route";
import { GET as getEdgeAssemble } from "@/app/api/edge-board/[sport]/assemble/route";
import { GET as getEdgeToday } from "@/app/api/edge-board/[sport]/today/route";
import { GET as getWaitlist } from "@/app/api/waitlist/route";
import { GET as getOddsWidget } from "@/app/api/odds-widget/[sport]/route";
import { GET as getRetentionReport } from "@/app/api/pro/retention/report/route";
import { POST as postRetentionPreview } from "@/app/api/pro/retention/alerts/preview/route";
import { GET as getInternalOps } from "@/app/api/internal/ops/route";
import EdgeBoardSportPage from "@/app/edge-board/[sport]/page";
import NflFairLinesPage from "@/app/(pro)/pro/nfl/fair-lines/page";
import NflEdgesDeskPage from "@/app/(pro)/pro/nfl/edges/page";
import NflWeeklySlatePage from "@/app/(pro)/pro/nfl/slate/[date]/page";
import NflFantasyPickemPage from "@/app/(pro)/pro/nfl/fantasy/pickem/page";
import PowerRatingsSportPage from "@/app/(pro)/pro/power-ratings/[sport]/page";
import KeiLinesSportPage from "@/app/(pro)/pro/kei-lines/[sport]/page";
import NflPropsBoardPage from "@/app/(pro)/pro/nfl/props/page";
import NflProjectionsPage from "@/app/(pro)/pro/nfl/projections/page";
import NflDfsPage from "@/app/(pro)/pro/nfl/dfs/page";
import NflSurvivorPage from "@/app/(pro)/pro/nfl/survivor/page";
import PredictionMarketPage from "@/app/(pro)/pro/prediction-market/page";
import ExecutionPage from "@/app/(pro)/pro/[sport]/execution/page";
import NflGameBoxesPage from "@/app/(pro)/pro/nfl/game-boxes/page";
import NflWeeklyFantasyPage from "@/app/(pro)/pro/nfl/weekly-fantasy/page";
import NflLineCurvePage from "@/app/(pro)/pro/nfl/line-curve/page";
import NflSeasonModelHubPage from "@/app/(pro)/pro/nfl/model/page";
import NflAwardsPage from "@/app/(pro)/pro/nfl/awards/page";
import NflFantasyDraftDeskPage from "@/app/(pro)/pro/nfl/fantasy/draft/page";
import FantasyTeamBuilderPage from "@/app/(pro)/pro/nfl/fantasy/builder/page";
import NflGuillotinePage from "@/app/(pro)/pro/nfl/fantasy/guillotine/page";
import NflSleepersPage from "@/app/(pro)/pro/nfl/fantasy/sleepers/page";
import FantasyPlayerDetailPage from "@/app/(pro)/pro/nfl/fantasy/player/[playerId]/page";
import ProPage from "@/app/(pro)/pro/page";
import ProOnboardingPage from "@/app/(pro)/pro/onboarding/page";
import RetentionAlertsPage from "@/app/(pro)/pro/retention/alerts/page";
import LimitationsPage from "@/app/limitations/page";
import ModelTransparencyPage from "@/app/(pro)/pro/model-transparency/page";
import InternalOpsPage from "@/app/internal/ops/page";
import CfbSeasonProjectionsPage from "@/app/(pro)/pro/cfb/projections/page";
import CfbSeasonModelHubPage from "@/app/(pro)/pro/cfb/model/page";
import CfbFuturesPage from "@/app/(pro)/pro/cfb/futures/page";
import CfbProjectGamePage from "@/app/(pro)/pro/cfb/project-game/page";
import CfbOfficialSlatePage from "@/app/(pro)/pro/cfb/slate/page";
import CfbConferencesIndexPage from "@/app/(pro)/pro/cfb/conferences/page";
import CfbConferencePreviewPage from "@/app/(pro)/pro/cfb/conferences/[conf]/page";
import CfbPreviewsIndexPage from "@/app/(pro)/pro/cfb/previews/page";
import CfbTeamPreviewPage from "@/app/(pro)/pro/cfb/previews/[slug]/page";
import CfbOverviewPage from "@/app/(pro)/pro/cfb/overview/page";
import CfbTeamsPowerPage from "@/app/(pro)/pro/cfb/teams/page";
import CfbTeamDetailPage from "@/app/(pro)/pro/cfb/teams/[team]/page";
import CfbLineCurvePage from "@/app/(pro)/pro/cfb/line-curve/page";
import SportFairLinesPage from "@/app/(pro)/pro/[sport]/fair-lines/page";
import SportEdgesPage from "@/app/(pro)/pro/[sport]/edges/page";
import NflOverviewPage from "@/app/(pro)/pro/nfl/overview/page";
import NflPlayerPreviewsPage from "@/app/(pro)/pro/nfl/player-previews/page";
import NflStandingsPage from "@/app/(pro)/pro/[sport]/standings/page";
import NflTeamIntelViewPage from "@/app/(pro)/pro/nfl/teams/[team]/[view]/page";
import NflClvTrackerPage from "@/app/(pro)/pro/clv-tracker/page";
import NflTeamsIndexPage from "@/app/(pro)/pro/nfl/teams/page";
import DeskRecordPage from "@/app/record/[sport]/page";
import EdgeBoardMobileQaPage from "@/app/dev/edge-board-mobile-qa/page";
import NflWallChart2026Page from "@/app/wall-chart/nfl-2026/page";
import HomeEdgePreview from "@/components/layout/HomeEdgePreview";
import OverviewEdgeBoardSlate from "@/components/pro/OverviewEdgeBoardSlate";
import { resolveKeiGames } from "@/lib/resolve-kei-lines";
import { generateWeeklyReport } from "@/lib/retention/report";
import { evaluateAlertRules } from "@/lib/retention/alert-rules";
import { defaultPrefsFor } from "@/lib/retention/prefs";
import { SYNTHETIC_NOW_ISO } from "@/lib/retention/synthetic-fixtures";
import { SAMPLE_PREVIEW_ROWS } from "@/lib/config/subscription-value";
import {
  organizationJsonLd,
  buildPublicSitemap,
  DEFAULT_OG_IMAGE,
} from "@/lib/seo";
import { getMailSender } from "@/lib/auth/mail-sender";
import { getWaitlistMailer } from "@/lib/waitlist/mailer";
import { createWiredDeliveryChannel } from "@/lib/retention/delivery";
import {
  T8_DECLARED_ONLY_SURFACE_IDS,
  T8_SURFACES,
  t8EvidenceCounts,
  t8ExecutedTargetIds,
  t8IsEditorialSurface,
  t8ScanForecastPayload,
} from "@/lib/nfl-t8-uncertified-leak";

function reactText(node: unknown): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(reactText).join(" ");
  if (typeof node === "object" && "type" in (node as object)) {
    const el = node as {
      type?: unknown;
      props?: Record<string, unknown>;
    };
    const chunks: string[] = [];
    if (typeof el.type === "function") {
      const fn = el.type as { name?: string; displayName?: string };
      chunks.push(fn.displayName ?? fn.name ?? "");
      const src = Function.prototype.toString.call(el.type);
      if (!src.includes("useState") && !src.includes("use client")) {
        try {
          const rendered = (el.type as (p: unknown) => unknown)(el.props);
          if (
            rendered &&
            typeof (rendered as { then?: unknown }).then !== "function"
          ) {
            chunks.push(reactText(rendered));
          }
        } catch {
          /* client component */
        }
      }
    }
    if (el.props) {
      for (const value of Object.values(el.props))
        chunks.push(reactText(value));
    }
    return chunks.join(" ");
  }
  return "";
}

async function jsonOf(res: Response): Promise<unknown> {
  const text = await res.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function surfaceById(id: string) {
  return T8_SURFACES.find((surface) => surface.id === id);
}

function syntheticLeaks(body: unknown, id?: string): string[] {
  const surface = id ? surfaceById(id) : undefined;
  const editorial = surface ? t8IsEditorialSurface(surface) : false;
  return t8ScanForecastPayload(body).filter((hit) => {
    const playLean =
      hit === "sentinel:PLAY" ||
      hit === "sentinel:LEAN" ||
      (hit.startsWith("token:") && /\b(PLAY|LEAN)\b/.test(hit));
    if (playLean) return !editorial;
    return hit.startsWith("sentinel:") || hit.startsWith("number:");
  });
}

function emptySearch() {
  return Promise.resolve({});
}

describe("T8 INVOKED surfaces through real handlers", () => {
  beforeEach(() => {
    delete process.env.NFL_CERT_SIGNER_PUBKEY;
    delete process.env.NFL_CERT_MANIFEST;
    delete process.env.NFL_CERT_MANIFEST_SIG;
    delete process.env.NFL_CERT_SERVED_ARTIFACT;
    delete process.env.CFB_CERT_SIGNER_PUBKEY;
    delete process.env.CFB_CERT_MANIFEST;
    delete process.env.CFB_CERT_MANIFEST_SIG;
    delete process.env.CFB_CERT_SERVED_ARTIFACT;
  });

  it("runs every non-declared surface through a real handler, page, or lib function", async () => {
    const executed = new Set<string>();
    const notFound = new Set<string>();
    const redirected = new Set<string>();

    async function execApi(
      id: string,
      res: Response | Promise<Response>,
    ): Promise<void> {
      const resolved = await res;
      if (resolved.status === 404) {
        notFound.add(id);
        return;
      }
      if (resolved.status === 307 || resolved.status === 308) {
        redirected.add(id);
        return;
      }
      executed.add(id);
      const body = await jsonOf(resolved);
      expect(syntheticLeaks(body, id), id).toEqual([]);
    }

    async function execPage(
      id: string,
      node: unknown | Promise<unknown>,
    ): Promise<void> {
      try {
        const text = reactText(await node);
        executed.add(id);
        expect(syntheticLeaks(text, id), id).toEqual([]);
      } catch (err) {
        const msg = String(err);
        if (msg.includes("NEXT_NOT_FOUND")) {
          notFound.add(id);
          return;
        }
        if (
          msg.includes("NEXT_REDIRECT") ||
          msg.includes("NEXT_HTTP_ERROR_FALLBACK")
        ) {
          redirected.add(id);
          return;
        }
        throw err;
      }
    }

    function execValue(id: string, value: unknown): void {
      executed.add(id);
      expect(syntheticLeaks(value, id), id).toEqual([]);
    }

    const req = (path: string, init?: RequestInit) =>
      new Request(`http://localhost${path}`, init);
    const jsonPost = (path: string, body: unknown) =>
      req(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

    await execApi(
      "edge-board-nfl-assemble",
      getEdgeAssemble(req("/api/edge-board/nfl/assemble"), {
        params: Promise.resolve({ sport: "nfl" }),
      }),
    );
    await execApi(
      "edge-board-nfl-today",
      getEdgeToday(req("/api/edge-board/nfl/today"), {
        params: Promise.resolve({ sport: "nfl" }),
      }),
    );
    await execPage(
      "edge-board-nfl-page",
      EdgeBoardSportPage({
        params: Promise.resolve({ sport: "nfl" }),
        searchParams: emptySearch(),
      }),
    );
    await execPage(
      "pro-nfl-fair-lines",
      NflFairLinesPage({ searchParams: emptySearch() }),
    );
    await execApi(
      "api-nfl-fair-lines",
      getNflFairLines(req("/api/nfl/fair-lines")),
    );
    await execPage(
      "pro-nfl-edges",
      NflEdgesDeskPage({ searchParams: emptySearch() }),
    );
    await execApi(
      "api-nfl-edges-desk",
      getNflEdgesDesk(req("/api/nfl/edges-desk")),
    );
    await execPage(
      "pro-nfl-slate-date",
      NflWeeklySlatePage({ params: Promise.resolve({ date: "2024-09-08" }) }),
    );
    await execPage(
      "pro-nfl-pickem",
      NflFantasyPickemPage({ searchParams: emptySearch() }),
    );
    await execPage(
      "pro-power-ratings-nfl",
      PowerRatingsSportPage({ params: Promise.resolve({ sport: "nfl" }) }),
    );
    await execPage(
      "pro-kei-lines-nfl",
      KeiLinesSportPage({ params: Promise.resolve({ sport: "nfl" }) }),
    );
    await execPage(
      "pro-nfl-props",
      NflPropsBoardPage({ searchParams: emptySearch() }),
    );
    await execPage(
      "pro-nfl-projections",
      NflProjectionsPage({ searchParams: emptySearch() }),
    );
    await execPage("pro-nfl-dfs", NflDfsPage({ searchParams: emptySearch() }));
    await execPage("pro-nfl-survivor", NflSurvivorPage());
    await execPage(
      "pro-prediction-market",
      PredictionMarketPage({ searchParams: emptySearch() }),
    );
    await execPage(
      "pro-nfl-execution",
      ExecutionPage({ params: Promise.resolve({ sport: "nfl" }) }),
    );
    execValue("resolve-kei-lines", await resolveKeiGames("nfl"));
    await execPage("pro-nfl-game-boxes", NflGameBoxesPage());
    await execPage(
      "pro-nfl-weekly-fantasy",
      NflWeeklyFantasyPage({ searchParams: emptySearch() }),
    );
    await execPage("pro-nfl-line-curve", NflLineCurvePage());
    await execPage("pro-nfl-model", NflSeasonModelHubPage());
    await execPage("pro-nfl-awards", NflAwardsPage());
    await execPage(
      "pro-nfl-fantasy-draft",
      NflFantasyDraftDeskPage({ searchParams: emptySearch() }),
    );
    await execPage(
      "pro-nfl-fantasy-builder",
      FantasyTeamBuilderPage({ searchParams: emptySearch() }),
    );
    await execPage(
      "pro-nfl-fantasy-guillotine",
      NflGuillotinePage({ searchParams: emptySearch() }),
    );
    await execPage(
      "pro-nfl-fantasy-sleepers",
      NflSleepersPage({ searchParams: emptySearch() }),
    );
    await execPage(
      "pro-nfl-fantasy-player",
      FantasyPlayerDetailPage({
        params: Promise.resolve({ playerId: "t8-player" }),
        searchParams: emptySearch(),
      }),
    );
    await execApi(
      "api-nfl-game-boxes",
      getNflGameBoxes(req("/api/nfl/season-engine/game-boxes")),
    );
    await execApi(
      "api-nfl-survivor",
      postNflSurvivor(jsonPost("/api/nfl/season-engine/survivor", { week: 5 })),
    );
    await execApi(
      "api-nfl-survivor-plan",
      postNflSurvivorPlan(
        jsonPost("/api/nfl/season-engine/survivor/plan", { picks: {} }),
      ),
    );
    await execApi(
      "api-nfl-survivor-suggest",
      postNflSurvivorSuggest(
        jsonPost("/api/nfl/season-engine/survivor/suggest-paths", {
          picks: {},
        }),
      ),
    );
    await execApi(
      "api-nfl-true-pr",
      getNflTruePr(req("/api/nfl/season-engine/true-pr")),
    );
    await execApi(
      "api-nfl-season-status",
      getNflStatus(req("/api/nfl/season-engine/status")),
    );
    await execApi(
      "api-line-curve",
      getLineCurve(req("/api/line-curve?sport=nfl")),
    );
    await execApi(
      "api-line-curve-optimize",
      postLineCurveOptimize(jsonPost("/api/line-curve/optimize", {})),
    );
    await execPage("pro-dashboard", ProPage());
    await execPage(
      "pro-dashboard-edge-slate",
      OverviewEdgeBoardSlate({ sport: "nfl", games: [] }),
    );
    await execPage("pro-onboarding", ProOnboardingPage());
    await execPage("retention-alerts", RetentionAlertsPage());
    execValue(
      "retention-report",
      generateWeeklyReport({
        userId: "u-t8",
        watchlist: [],
        rules: [],
        prefs: defaultPrefsFor("u-t8", new Date(SYNTHETIC_NOW_ISO)),
        now: SYNTHETIC_NOW_ISO,
      }).html,
    );
    execValue(
      "retention-alerts-rules",
      evaluateAlertRules({
        rules: [],
        events: [],
        prefs: defaultPrefsFor("u-t8", new Date(SYNTHETIC_NOW_ISO)),
        watchlist: [],
        now: SYNTHETIC_NOW_ISO,
      }),
    );
    await execApi("waitlist", getWaitlist());
    execValue("sample-preview", SAMPLE_PREVIEW_ROWS);
    await execPage("limitations", LimitationsPage());
    await execPage("model-transparency", ModelTransparencyPage());
    await execPage("internal-ops", InternalOpsPage());
    await execApi("api-internal-ops", getInternalOps());
    execValue("sitemap", buildPublicSitemap());
    execValue("og-default", { image: DEFAULT_OG_IMAGE });
    execValue(
      "mail-sender",
      await getMailSender().send({
        to: "t8@example.test",
        subject: "t8",
        text: "noop",
      }),
    );
    execValue(
      "waitlist-mailer",
      await getWaitlistMailer().enqueueConfirmation({
        email: "t8@example.test",
        token: "t8",
      }),
    );
    execValue(
      "retention-delivery",
      await createWiredDeliveryChannel().send({
        id: "t8",
        userId: "u-t8",
        hit: {
          ruleId: "t8",
          ruleKind: "LINE_MOVE",
          eventId: "t8",
          eventType: "line_move",
          reason: "noop",
          label: "t8",
          delivery: "noop",
        },
      }),
    );
    execValue("seo-jsonld", organizationJsonLd());
    await execPage(
      "cfb-edge-board-page",
      EdgeBoardSportPage({
        params: Promise.resolve({ sport: "cfb" }),
        searchParams: emptySearch(),
      }),
    );
    await execApi("cfb-fair-lines-api", getCfbFairLines());
    await execApi("ncaaf-fair-lines-api", getNcaafFairLines());
    await execPage("pro-cfb-line-curve", CfbLineCurvePage());
    await execPage("home-edge-preview", HomeEdgePreview());
    await execPage("pro-cfb-projections", CfbSeasonProjectionsPage());
    await execPage(
      "pro-cfb-model",
      CfbSeasonModelHubPage({ searchParams: emptySearch() }),
    );
    await execPage(
      "pro-cfb-futures",
      CfbFuturesPage({ searchParams: emptySearch() }),
    );
    await execPage(
      "pro-cfb-project-game",
      CfbProjectGamePage({ searchParams: emptySearch() }),
    );
    await execPage(
      "pro-cfb-slate",
      CfbOfficialSlatePage({ searchParams: emptySearch() }),
    );
    await execPage("pro-cfb-conferences", CfbConferencesIndexPage());
    await execPage(
      "pro-cfb-conferences-detail",
      CfbConferencePreviewPage({ params: Promise.resolve({ conf: "sec" }) }),
    );
    await execPage("pro-cfb-previews", CfbPreviewsIndexPage());
    await execPage(
      "pro-cfb-previews-detail",
      CfbTeamPreviewPage({ params: Promise.resolve({ slug: "uga" }) }),
    );
    await execPage("pro-cfb-overview", CfbOverviewPage());
    await execPage(
      "pro-cfb-teams",
      CfbTeamsPowerPage({ searchParams: emptySearch() }),
    );
    await execPage(
      "pro-cfb-teams-detail",
      CfbTeamDetailPage({ params: Promise.resolve({ team: "uga" }) }),
    );
    await execApi(
      "api-cfb-season-status",
      getCfbStatus(req("/api/cfb/season-engine/status")),
    );
    await execApi(
      "api-cfb-project-game",
      postCfbProjectGame(
        jsonPost("/api/cfb/season-engine/project-game", {
          homeTeam: "UGA",
          awayTeam: "CLEM",
        }),
      ),
    );
    await execApi(
      "api-cfb-simulate",
      postCfbSimulate(
        jsonPost("/api/cfb/season-engine/simulate", { nSims: 10 }),
      ),
    );
    await execApi(
      "api-cfb-performance",
      getCfbPerformance(req("/api/cfb/season-engine/performance")),
    );
    await execPage(
      "pro-cfb-fair-lines",
      SportFairLinesPage({ params: Promise.resolve({ sport: "cfb" }) }),
    );
    await execPage(
      "pro-cfb-edges",
      SportEdgesPage({ params: Promise.resolve({ sport: "cfb" }) }),
    );
    await execPage(
      "pro-power-ratings-cfb",
      PowerRatingsSportPage({ params: Promise.resolve({ sport: "cfb" }) }),
    );
    await execPage(
      "pro-kei-lines-cfb",
      KeiLinesSportPage({ params: Promise.resolve({ sport: "cfb" }) }),
    );
    await execPage("pro-nfl-overview", NflOverviewPage());
    await execPage("pro-nfl-player-previews", NflPlayerPreviewsPage());
    await execPage(
      "pro-nfl-standings",
      NflStandingsPage({
        params: Promise.resolve({ sport: "nfl" }),
        searchParams: emptySearch(),
      }),
    );
    await execPage(
      "pro-nfl-teams-view",
      NflTeamIntelViewPage({
        params: Promise.resolve({ team: "KC", view: "overview" }),
        searchParams: emptySearch(),
      }),
    );
    await execPage("pro-nfl-clv-tracker", NflClvTrackerPage());
    await execPage(
      "pro-nfl-teams",
      NflTeamsIndexPage({ searchParams: emptySearch() }),
    );
    await execPage(
      "record-sport",
      DeskRecordPage({
        params: Promise.resolve({ sport: "nfl" }),
        searchParams: emptySearch(),
      }),
    );
    await execApi(
      "cron-warm-page-data",
      getCronWarm(req("/api/cron/warm-page-data")),
    );
    await execApi(
      "cron-desk-record-refresh",
      getCronDesk(req("/api/cron/desk-record-refresh")),
    );
    await execApi(
      "api-odds-widget",
      getOddsWidget(req("/api/odds-widget/nfl"), {
        params: Promise.resolve({ sport: "nfl" }),
      }),
    );
    await execPage("dev-edge-board-mobile-qa", EdgeBoardMobileQaPage());
    await execPage("wall-chart-nfl", NflWallChart2026Page());
    await execApi("api-pro-retention-report", getRetentionReport());
    await execApi("api-pro-retention-alerts-preview", postRetentionPreview());

    executed.delete("retention-alerts-rules");

    const invoked = new Set([...executed, ...notFound, ...redirected]);
    const target = t8ExecutedTargetIds().sort();
    const missing = target.filter((id) => !invoked.has(id));
    const extra = [...invoked].filter((id) => !target.includes(id)).sort();
    expect(missing, `missing INVOKED ids: ${missing.join(",")}`).toEqual([]);
    expect(extra).toEqual([]);
    expect(invoked.size).toBe(t8EvidenceCounts().invoked);
    expect(t8EvidenceCounts()).toEqual({
      declared: 95,
      invoked: 92,
      declaredOnly: 3,
    });
    expect([...T8_DECLARED_ONLY_SURFACE_IDS].sort()).toEqual([
      "android-odds-widget",
      "c10-model-service",
      "rss-injury",
    ]);
    // Honest labels: not-found/redirect are not EXECUTED.
    expect([...notFound].sort()).toEqual(["api-odds-widget", "waitlist"]);
    expect([...redirected].sort()).toEqual([]);
    expect(executed.size).toBe(90);
  });
});
