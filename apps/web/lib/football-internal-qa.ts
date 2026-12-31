/**
 * T8 — INTERNAL QA is env AND an authenticated ADMIN session.
 * Never a subscriber CLEAR. Do not read NEXT_PUBLIC_* here.
 *
 * Subscriber paint: signed cert manifest (Ryan / IMV) + observed payload
 * (runId + sha of the served artifact). Never bind with `{}`.
 */
import "server-only";

import { NextResponse } from "next/server";
import {
  evaluateCfbSubscriberForecastRelease,
  evaluateNflSubscriberForecastRelease,
  footballPublicNumbersAssembleUnavailablePayload,
  isCfbSportKey,
  isNflEdgeBoardInternalEnvArmed,
  isCfbEdgeBoardInternalEnvArmed,
  isNflSportKey,
  type NflFairLinesCertObserved,
  type NflSubscriberForecastReleaseDecision,
} from "@/lib/cfb-edge-board-public";
import {
  loadServedFootballForecastObserved,
  loadVerifiedFootballCertBinding,
} from "@/lib/football-cert-manifest";
import {
  classifyLineCurveSport,
  collectOptimizeLineCurveSports,
} from "@/lib/line-curve/sport-gate";
import { pageDataCacheHeaders } from "@/lib/page-data-cache";

export async function isFootballInternalQaAllowed(
  sport: "nfl" | "cfb",
): Promise<boolean> {
  const envArmed =
    sport === "nfl"
      ? isNflEdgeBoardInternalEnvArmed()
      : isCfbEdgeBoardInternalEnvArmed();
  if (!envArmed) return false;
  const { getStaffAccessState } = await import("@/lib/auth/staff");
  return (await getStaffAccessState()) === "authorized";
}

function releaseFromVerified(
  sport: "nfl" | "cfb",
  input: {
    internalOverride: boolean;
    observed: NflFairLinesCertObserved;
  },
): NflSubscriberForecastReleaseDecision {
  const verified = loadVerifiedFootballCertBinding(sport);
  const evaluate =
    sport === "nfl"
      ? evaluateNflSubscriberForecastRelease
      : evaluateCfbSubscriberForecastRelease;
  if (!verified.ok) {
    if (input.internalOverride) {
      return { allowed: true, reason: "internal_qa_override", cert: 0 };
    }
    const flagged = evaluate({
      internalOverride: false,
      observed: input.observed,
      expected: verified.expected,
    });
    if (!flagged.allowed && flagged.reason === "public_flag_off") {
      return flagged;
    }
    return { allowed: false, reason: verified.reason, cert: 0 };
  }
  return evaluate({
    internalOverride: input.internalOverride,
    observed: input.observed,
    expected: verified.expected,
  });
}

export async function evaluateNflSubscriberForecastReleaseForRequest(
  observed?: NflFairLinesCertObserved,
): Promise<NflSubscriberForecastReleaseDecision> {
  return releaseFromVerified("nfl", {
    internalOverride: await isFootballInternalQaAllowed("nfl"),
    observed: observed ?? loadServedFootballForecastObserved("nfl"),
  });
}

export async function evaluateCfbSubscriberForecastReleaseForRequest(
  observed?: NflFairLinesCertObserved,
): Promise<NflSubscriberForecastReleaseDecision> {
  return releaseFromVerified("cfb", {
    internalOverride: await isFootballInternalQaAllowed("cfb"),
    observed: observed ?? loadServedFootballForecastObserved("cfb"),
  });
}

export function footballForecastJsonResponse(
  body: unknown,
  status = 200,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: pageDataCacheHeaders({ cacheable: false }),
  });
}

export async function footballUncertifiedForecastHttpResponse(
  sport: string | null | undefined,
): Promise<NextResponse | null> {
  const key = isNflSportKey(sport)
    ? "nfl"
    : isCfbSportKey(sport)
      ? "cfb"
      : null;
  if (!key) return null;
  const decision =
    key === "nfl"
      ? await evaluateNflSubscriberForecastReleaseForRequest()
      : await evaluateCfbSubscriberForecastReleaseForRequest();
  if (decision.allowed) return null;
  return NextResponse.json(
    {
      ...footballPublicNumbersAssembleUnavailablePayload(key),
      reason: decision.reason,
      cert: 0 as const,
    },
    {
      status: 503,
      headers: pageDataCacheHeaders({ cacheable: false }),
    },
  );
}

export async function footballUncertifiedLineCurveHttpResponse(
  sportRaw: unknown,
): Promise<NextResponse | null> {
  const classified = classifyLineCurveSport(sportRaw);
  if (classified.kind === "allowlisted") return null;
  if (classified.kind === "rejected") {
    return NextResponse.json(
      {
        error: "unsupported_line_curve_sport",
        reason: "sport_not_allowlisted",
        cert: 0 as const,
      },
      {
        status: 503,
        headers: pageDataCacheHeaders({ cacheable: false }),
      },
    );
  }
  return footballUncertifiedForecastHttpResponse(classified.sport);
}

export async function footballUncertifiedLineCurveOptimizeResponse(body: {
  sport?: unknown;
  legA?: { snapshot?: { sport?: unknown }; model?: { sport?: unknown } };
  legB?: { snapshot?: { sport?: unknown }; model?: { sport?: unknown } };
}): Promise<NextResponse | null> {
  const sports = collectOptimizeLineCurveSports(body);
  const requested = sports.filter((value) => value != null && value !== "");
  if (requested.length === 0) {
    return footballUncertifiedLineCurveHttpResponse("");
  }
  for (const sport of requested) {
    const denied = await footballUncertifiedLineCurveHttpResponse(sport);
    if (denied) return denied;
  }
  return null;
}
