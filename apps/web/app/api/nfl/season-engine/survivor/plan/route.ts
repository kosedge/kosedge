import { NextResponse } from "next/server";
import { gateEntitledOrInternalSecret } from "@/lib/auth/internal-secret";
import {
  footballForecastJsonResponse,
  footballUncertifiedForecastHttpResponse,
} from "@/lib/football-internal-qa";
import { fetchSeasonEngineSurvivorPlan } from "@/lib/nfl-season-engine";
import {
  duplicateSurvivorPlanTeams,
  NFL_INTERACTIVE_N_SURVIVOR_PATHS,
  slimInteractiveSurvivorPlan,
  type InjuryPathInput,
} from "@/lib/nfl-season-engine-format";
import {
  emptySurvivorPlanCacheKey,
  getEmptySurvivorPlan,
  setEmptySurvivorPlan,
} from "@/lib/nfl-survivor-empty-plan-cache";
import { overlaySurvivorPlanWithKei } from "@/lib/nfl-survivor-kei";
import { fetchNflFairLines } from "@/lib/nfl-fair-lines";
import { presentNflFailClosedFairLinesBoard } from "@/lib/nfl-assemble-fail-closed";
import { footballPublicNumbersAssembleUnavailablePayload } from "@/lib/cfb-edge-board-public";
import { UPSTREAM_TIMEOUT_MS } from "@/lib/upstream-fetch";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isEmptyPicks(picks: Record<string, string>): boolean {
  return Object.keys(picks).length === 0;
}

async function withKeiOverlay(
  payload: Record<string, unknown>,
  season: number,
): Promise<Record<string, unknown> | null> {
  try {
    const board = await fetchNflFairLines({
      season,
      daysAhead: 120,
      includePastDays: 2,
    });
    if (board.error || !board.lines.length) return null;
    return overlaySurvivorPlanWithKei(
      payload,
      presentNflFailClosedFairLinesBoard(board.lines, {
        expectedModelVersion: board.modelVersion,
      }),
    );
  } catch {
    // N4: fair-lines error → unavailable, never raw engine win probabilities.
    return null;
  }
}

function nflSurvivorUnavailable() {
  return NextResponse.json(
    footballPublicNumbersAssembleUnavailablePayload("nfl"),
    { status: 503 },
  );
}

export async function POST(req: Request) {
  const denied = await gateEntitledOrInternalSecret(req);
  if (denied) return denied;
  const uncertified = await footballUncertifiedForecastHttpResponse("nfl");
  if (uncertified) return uncertified;
  let raw: Record<string, unknown> = {};
  try {
    raw = (await req.json()) as Record<string, unknown>;
  } catch {
    raw = {};
  }

  const picksRaw = raw.picks;
  const picks =
    picksRaw && typeof picksRaw === "object" && !Array.isArray(picksRaw)
      ? (picksRaw as Record<string, string>)
      : {};

  const dupes = duplicateSurvivorPlanTeams(picks);
  if (dupes.length) {
    return NextResponse.json(
      {
        error: `Team ${dupes.join(", ")} locked in multiple weeks; survivor allows one use`,
        used_teams: Object.values(picks),
        locked_picks: picks,
        weeks: [],
      },
      { status: 400 },
    );
  }

  const nSims =
    typeof raw.nSims === "number"
      ? raw.nSims
      : typeof raw.n_sims === "number"
        ? raw.n_sims
        : NFL_INTERACTIVE_N_SURVIVOR_PATHS;
  const topN =
    typeof raw.topN === "number"
      ? raw.topN
      : typeof raw.top_n === "number"
        ? raw.top_n
        : undefined;
  const seed = typeof raw.seed === "number" ? raw.seed : 42;
  const season =
    typeof raw.season === "number"
      ? raw.season
      : typeof raw.season === "string"
        ? Number(raw.season)
        : 2026;
  const includeDiagnostics =
    typeof raw.includeDiagnostics === "boolean"
      ? raw.includeDiagnostics
      : typeof raw.include_diagnostics === "boolean"
        ? raw.include_diagnostics
        : false;
  const injuryPaths = Array.isArray(raw.injuryPaths)
    ? (raw.injuryPaths as InjuryPathInput[])
    : Array.isArray(raw.injury_paths)
      ? (raw.injury_paths as InjuryPathInput[])
      : undefined;

  const cacheKey =
    isEmptyPicks(picks) && !injuryPaths?.length
      ? emptySurvivorPlanCacheKey({
          season,
          nSims,
          seed,
          topN: topN ?? 32,
          includeDiagnostics,
        })
      : null;
  if (cacheKey) {
    const cached = getEmptySurvivorPlan(cacheKey);
    if (cached && typeof cached === "object") {
      const base = includeDiagnostics
        ? (cached as Record<string, unknown>)
        : slimInteractiveSurvivorPlan(cached as Record<string, unknown>);
      const overlaid = await withKeiOverlay(base, season);
      if (!overlaid) return nflSurvivorUnavailable();
      return footballForecastJsonResponse("nfl", overlaid);
    }
  }

  const interactive = nSims <= 200;
  const result = await fetchSeasonEngineSurvivorPlan({
    picks,
    nSims,
    season,
    seed,
    demo: typeof raw.demo === "boolean" ? raw.demo : undefined,
    topN,
    injuryPaths,
    includeDiagnostics,
    timeoutMs: interactive
      ? UPSTREAM_TIMEOUT_MS.seasonEngineInteractive
      : UPSTREAM_TIMEOUT_MS.seasonEngine,
  });

  if (result.error) {
    const status =
      /bye|not scheduled|multiple weeks|Unknown team|Invalid/i.test(
        result.error,
      )
        ? 400
        : /timed out/i.test(result.error)
          ? 504
          : 502;
    const warming =
      status === 504
        ? {
            ...result,
            error:
              "Engine warming — survivor rankings timed out. Retry in a few seconds; this is not a blank hang.",
          }
        : result;
    return footballForecastJsonResponse("nfl", warming, status);
  }
  const payload = includeDiagnostics
    ? (result as unknown as Record<string, unknown>)
    : slimInteractiveSurvivorPlan(result as unknown as Record<string, unknown>);
  if (cacheKey) setEmptySurvivorPlan(cacheKey, payload);
  const overlaid = await withKeiOverlay(payload, season);
  if (!overlaid) return nflSurvivorUnavailable();
  return footballForecastJsonResponse("nfl", overlaid);
}
