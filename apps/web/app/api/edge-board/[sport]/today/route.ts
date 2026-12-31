import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { logError } from "@/lib/logger";
import { EdgeBoardResponseSchema } from "@kosedge/contracts";
import type { EdgeBoardRow } from "@kosedge/contracts";
import { assembleEdgeBoardRows } from "@/lib/build-edge-board-rows";
import { loadEdgeBoardFallback } from "@/lib/edge-board-fallback";
import { applyNflFailClosedToAssembledBoard } from "@/lib/nfl-assemble-fail-closed";
import { scrubEdgeBoardAssembleCustomerRows } from "@/lib/edge-board-assemble-quarantine";
import { getOddsApiKeys } from "@/lib/odds-api-keys";
import { getSport } from "@/lib/sports";
import { fetchEdgeBoard, SPORT_KEY_MAP } from "@/lib/odds-api";
import { getCache, setCache } from "@/lib/cache/redis";
import {
  footballPublicNumbersAssembleUnavailablePayload,
  isFootballPublicNumbersDisabled,
} from "@/lib/cfb-edge-board-public";
import { PAGE_DATA_NO_STORE } from "@/lib/page-data-cache";
import {
  internalSecretErrorResponse,
  verifyInternalApiSecret,
} from "@/lib/auth/internal-secret";

export const dynamic = "force-dynamic";

/** Odds refresh at most every 6 hours to avoid burning API credits (500/mo free tier). */
const ODDS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
/** Gate B: today is staff-only — never public CDN. */
const CACHE_HEADERS = {
  "cache-control": PAGE_DATA_NO_STORE,
};

const sportCache = new Map<string, { rows: unknown[]; ts: number }>();
/** v8: fail-closed re-gate on every cache hit; NFL has no stale-200 fallback. */
const cacheKeyForSport = (sport: string, slate: string) =>
  `edge-board:${sport}:today:v8:${slate}`;

/** Test hook so cache-hit goldens can force the redis path. */
export function resetTodaySportCacheForTests(): void {
  sportCache.clear();
}

function nflTodayUnavailable(requestId: string) {
  return json(footballPublicNumbersAssembleUnavailablePayload("nfl"), 503, {
    "x-request-id": requestId,
  });
}

function gateTodayRows(
  sport: string,
  rows: unknown[],
  nowMs: number,
): EdgeBoardRow[] {
  if (sport !== "nfl") return rows as EdgeBoardRow[];
  return applyNflFailClosedToAssembledBoard(rows as EdgeBoardRow[], { nowMs });
}

/** N-C: gate then scrub internals on the customer/staff JSON only — never cache. */
function presentTodayRows(
  sport: string,
  rows: unknown[],
  nowMs: number,
): EdgeBoardRow[] {
  return scrubEdgeBoardAssembleCustomerRows(
    gateTodayRows(sport, rows, nowMs),
    sport,
  );
}

function json(
  data: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
) {
  return NextResponse.json(data, {
    status,
    headers: {
      ...CACHE_HEADERS,
      ...extraHeaders,
    },
  });
}

function getRequestId(req: Request) {
  return (
    req.headers.get("x-request-id") ||
    req.headers.get("x-correlation-id") ||
    crypto.randomUUID()
  );
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ sport: string }> },
) {
  const { sport } = await params;
  const valid = getSport(sport);
  if (!valid) {
    return json({ error: "Unknown sport", sport }, 400);
  }

  const requestId = getRequestId(req);

  const secret = verifyInternalApiSecret(req);
  if (!secret.ok) {
    return internalSecretErrorResponse(secret, { requestId });
  }

  // Coming Soon: NFL/CFB house numbers stay fail-closed unless INTERNAL override.
  if (isFootballPublicNumbersDisabled(sport)) {
    return json(footballPublicNumbersAssembleUnavailablePayload(sport), 503, {
      "x-request-id": requestId,
    });
  }

  const now = Date.now();
  const url = new URL(req.url);
  const skipCache = url.searchParams.get("refresh") === "1";
  const slateParam = url.searchParams.get("slate");
  // NFL: week1 (default) | full. Legacy aliases: live → week1, all → full.
  const slateRaw = String(slateParam ?? "")
    .trim()
    .toLowerCase();
  const slate: "week1" | "full" =
    sport === "nfl" && (slateRaw === "full" || slateRaw === "all")
      ? "full"
      : "week1";
  const cacheBucket = `${sport}:${slate}`;
  const cached = sportCache.get(cacheBucket);
  if (!skipCache && cached && now - cached.ts < ODDS_CACHE_TTL_MS) {
    return json(
      { rows: presentTodayRows(sport, cached.rows as unknown[], now) },
      200,
      { "x-request-id": requestId },
    );
  }
  if (!skipCache) {
    const distributed = await getCache<{ rows: unknown[]; ts: number }>(
      cacheKeyForSport(sport, slate),
    );
    if (distributed && now - distributed.ts < ODDS_CACHE_TTL_MS) {
      sportCache.set(cacheBucket, distributed);
      return json(
        { rows: presentTodayRows(sport, distributed.rows as unknown[], now) },
        200,
        { "x-request-id": requestId },
      );
    }
  }

  let oddsRows: Awaited<ReturnType<typeof fetchEdgeBoard>> = [];
  const keys = getOddsApiKeys();
  if (keys.length && SPORT_KEY_MAP[sport]) {
    for (const key of keys) {
      try {
        oddsRows = await fetchEdgeBoard(sport, key);
        if (oddsRows.length > 0) break;
      } catch (e) {
        logError(e instanceof Error ? e : new Error(String(e)), {
          sport,
          route: "edge-board/today",
        });
      }
    }
  }

  if (sport !== "nfl") {
    if (
      oddsRows.length === 0 &&
      cached &&
      (cached.rows as unknown[]).length > 0
    ) {
      return json({ rows: cached.rows }, 200, { "x-request-id": requestId });
    }
    // When Odds API is empty (quota/outage), use shipped last-known snapshot.
    if (oddsRows.length === 0) {
      oddsRows = loadEdgeBoardFallback(sport);
    }
  }

  try {
    const rows = await assembleEdgeBoardRows(sport, oddsRows, { slate });
    // Cache gated-unscrubbed so the next hit can re-gate. Scrub the response only.
    const gated = gateTodayRows(sport, rows, now);
    const presented = presentTodayRows(sport, gated, now);
    const parsed = EdgeBoardResponseSchema.safeParse({ rows: presented });
    if (!parsed.success) {
      if (sport === "nfl") return nflTodayUnavailable(requestId);
      if (cached)
        return json({ rows: cached.rows }, 200, { "x-request-id": requestId });
      return json({ rows: [] }, 200, { "x-request-id": requestId });
    }
    sportCache.set(cacheBucket, { rows: gated, ts: now });
    await setCache(
      cacheKeyForSport(sport, slate),
      { rows: gated, ts: now },
      Math.ceil(ODDS_CACHE_TTL_MS / 1000),
    );
    return json(parsed.data, 200, { "x-request-id": requestId });
  } catch (e) {
    logError(e instanceof Error ? e : new Error(String(e)), {
      sport,
      route: "edge-board/today",
    });
    if (sport === "nfl") return nflTodayUnavailable(requestId);
    if (cached)
      return json({ rows: cached.rows }, 200, { "x-request-id": requestId });
    return json({ rows: [] }, 200, { "x-request-id": requestId });
  }
}
