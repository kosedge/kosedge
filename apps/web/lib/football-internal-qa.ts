/**
 * T8 — INTERNAL QA is env AND an authenticated ADMIN session.
 * Never a subscriber CLEAR. Do not read NEXT_PUBLIC_* here.
 *
 * Subscriber paint: signed cert manifest (Ryan / IMV) + observed payload
 * hashed from the body about to be returned. Never bind with env artifacts.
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
  extractForecastRunId,
  loadVerifiedFootballCertBinding,
  observeForecastArtifact,
} from "@/lib/football-cert-manifest";
import {
  classifyLineCurveSport,
  collectOptimizeLineCurveSports,
  collectPostLineCurveSports,
  lineCurveSportsMismatch,
  optimizeLegMissingSport,
} from "@/lib/line-curve/sport-gate";
import { pageDataCacheHeaders } from "@/lib/page-data-cache";

const PRE_FETCH_DENY = new Set([
  "public_flag_off",
  "missing_signer_key",
  "missing_manifest",
  "missing_signature",
  "invalid_signature",
  "invalid_manifest",
  "invalid_signer",
  "sport_mismatch",
  "max_age_hours_exceeded",
]);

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
    observed?: NflFairLinesCertObserved;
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
    observed,
  });
}

export async function evaluateCfbSubscriberForecastReleaseForRequest(
  observed?: NflFairLinesCertObserved,
): Promise<NflSubscriberForecastReleaseDecision> {
  return releaseFromVerified("cfb", {
    internalOverride: await isFootballInternalQaAllowed("cfb"),
    observed,
  });
}

export async function footballForecastJsonResponse(
  sport: "nfl" | "cfb",
  body: unknown,
  status = 200,
): Promise<NextResponse> {
  const observed = observeForecastArtifact(extractForecastRunId(body), body);
  const decision =
    sport === "nfl"
      ? await evaluateNflSubscriberForecastReleaseForRequest(observed)
      : await evaluateCfbSubscriberForecastReleaseForRequest(observed);
  if (!decision.allowed) {
    return NextResponse.json(
      {
        ...footballPublicNumbersAssembleUnavailablePayload(sport),
        reason: decision.reason,
        cert: 0 as const,
      },
      {
        status: 503,
        headers: pageDataCacheHeaders({ cacheable: false }),
      },
    );
  }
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
  if (!PRE_FETCH_DENY.has(decision.reason)) return null;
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

function lineCurveDenyJson(
  error: string,
  reason: string,
  status: number,
): NextResponse {
  return NextResponse.json(
    { error, reason, cert: 0 as const },
    {
      status,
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
    const status = classified.sport === "football" ? 400 : 503;
    const reason =
      classified.sport === "football"
        ? "sport_ambiguous"
        : "sport_not_allowlisted";
    return lineCurveDenyJson("unsupported_line_curve_sport", reason, status);
  }
  const decision =
    classified.sport === "nfl"
      ? await evaluateNflSubscriberForecastReleaseForRequest()
      : await evaluateCfbSubscriberForecastReleaseForRequest();
  if (decision.allowed) return null;
  // Pre-fetch only for flag/signer failures. A valid cert with no
  // observed payload is observed_binding_unavailable — compute the
  // curve and bind the hashed body instead of copying expected.
  if (!PRE_FETCH_DENY.has(decision.reason)) return null;
  return NextResponse.json(
    {
      ...footballPublicNumbersAssembleUnavailablePayload(classified.sport),
      reason: decision.reason,
      cert: 0 as const,
    },
    {
      status: 503,
      headers: pageDataCacheHeaders({ cacheable: false }),
    },
  );
}

export async function footballLineCurveJsonResponse(
  sportRaw: unknown,
  body: unknown,
  status = 200,
): Promise<NextResponse> {
  const classified = classifyLineCurveSport(sportRaw);
  if (classified.kind === "football") {
    return footballForecastJsonResponse(classified.sport, body, status);
  }
  return NextResponse.json(body, {
    status,
    headers: pageDataCacheHeaders({ cacheable: false }),
  });
}

export async function footballUncertifiedLineCurvePostResponse(body: {
  sport?: unknown;
  snapshot?: { sport?: unknown };
  model?: { sport?: unknown };
}): Promise<NextResponse | null> {
  const sports = collectPostLineCurveSports(body);
  if (lineCurveSportsMismatch(sports)) {
    return lineCurveDenyJson(
      "line_curve_sport_mismatch",
      "sport_mismatch",
      400,
    );
  }
  for (const sport of sports) {
    if (sport == null || sport === "") continue;
    const denied = await footballUncertifiedLineCurveHttpResponse(sport);
    if (denied) return denied;
  }
  const bodySport = body.sport ?? body.snapshot?.sport ?? body.model?.sport;
  return footballUncertifiedLineCurveHttpResponse(bodySport);
}

export async function footballUncertifiedLineCurveOptimizeResponse(body: {
  sport?: unknown;
  legA?: { snapshot?: { sport?: unknown }; model?: { sport?: unknown } };
  legB?: { snapshot?: { sport?: unknown }; model?: { sport?: unknown } };
}): Promise<NextResponse | null> {
  if (optimizeLegMissingSport(body)) {
    return lineCurveDenyJson(
      "line_curve_sport_required",
      "sport_missing_on_leg",
      400,
    );
  }
  const sports = collectOptimizeLineCurveSports(body);
  if (lineCurveSportsMismatch(sports)) {
    return lineCurveDenyJson(
      "line_curve_sport_mismatch",
      "sport_mismatch",
      400,
    );
  }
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
