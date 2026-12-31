/**
 * T8 — INTERNAL QA is env AND an authenticated ADMIN session.
 * Never a subscriber CLEAR. Do not read NEXT_PUBLIC_* here.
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
  type NflSubscriberForecastReleaseDecision,
} from "@/lib/cfb-edge-board-public";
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

export async function evaluateNflSubscriberForecastReleaseForRequest(): Promise<NflSubscriberForecastReleaseDecision> {
  return evaluateNflSubscriberForecastRelease({
    internalOverride: await isFootballInternalQaAllowed("nfl"),
  });
}

export async function evaluateCfbSubscriberForecastReleaseForRequest(): Promise<NflSubscriberForecastReleaseDecision> {
  return evaluateCfbSubscriberForecastRelease({
    internalOverride: await isFootballInternalQaAllowed("cfb"),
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
