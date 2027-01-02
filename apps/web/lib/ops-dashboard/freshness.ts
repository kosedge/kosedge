import type { NflDataFreshnessPayload } from "@/lib/nfl-data-freshness";
import {
  isOpsOnlyFreshnessBlocker,
  isResidualHonestyFreshnessBlocker,
} from "@/lib/nfl-data-freshness";
import type { OpsPanelItem, OpsPanelState, OpsSport } from "./types";
import { OPS_SPORTS } from "./types";

const TRANSPORT_BLOCKERS = new Set([
  "freshness_fetch_failed",
  "freshness_timeout",
  "freshness_http_error",
  "model_service_unconfigured",
]);

export type FreshnessProbeKind = "nfl-data-freshness" | "none";

export const FRESHNESS_PROBE_BY_SPORT: Record<OpsSport, FreshnessProbeKind> = {
  nfl: "nfl-data-freshness",
  cfb: "none",
  mlb: "none",
  nba: "none",
  nhl: "none",
  wnba: "none",
  ncaam: "none",
};

export type FreshnessClassifyInput = {
  sport: OpsSport;
  c10Holds: boolean;
  /** Existing web freshness payload, if a probe ran. */
  payload?: NflDataFreshnessPayload | null;
};

/**
 * Map owned-data freshness onto ops states.
 *
 * Railway-backed probes (NFL data freshness hits model-service) are
 * OFFLINE-EXPECTED while C10 holds — including when a stale payload
 * would otherwise look like OK. That is containment, never a pass.
 */
export function classifySportFreshness(
  input: FreshnessClassifyInput,
): OpsPanelItem {
  const probe = FRESHNESS_PROBE_BY_SPORT[input.sport];
  const railwayBacked = probe !== "none";
  const label = input.sport.toUpperCase();

  if (probe === "none") {
    return {
      id: `freshness-${input.sport}`,
      label,
      state: "unknown",
      detail: "not wired — no freshness library on web for this sport",
    };
  }

  if (input.c10Holds && railwayBacked) {
    return {
      id: `freshness-${input.sport}`,
      label,
      state: "offline-expected",
      detail: "C10 containment — Railway model-service not probed (not a pass)",
    };
  }

  const payload = input.payload;
  if (!payload) {
    return {
      id: `freshness-${input.sport}`,
      label,
      state: "unknown",
      detail: "freshness probe returned no payload",
    };
  }

  const blockers = payload.blockers ?? [];
  const status = String(payload.status || "");

  if (status === "ok") {
    return {
      id: `freshness-${input.sport}`,
      label,
      state: "ok",
      detail: "owned-data freshness ok",
      facts: {
        inSeason: payload.in_season ?? null,
        season: payload.season ?? null,
        week: payload.week ?? null,
      },
    };
  }

  if (status === "probe_unavailable") {
    return {
      id: `freshness-${input.sport}`,
      label,
      state: "unknown",
      detail: payload.error || "freshness probe unavailable",
    };
  }

  const boardBlockers = blockers.filter(
    (b) =>
      !TRANSPORT_BLOCKERS.has(b) &&
      !isOpsOnlyFreshnessBlocker(b) &&
      !isResidualHonestyFreshnessBlocker(b),
  );

  if (
    (status === "degraded" || status === "failed") &&
    (boardBlockers.length > 0 || blockers.length === 0)
  ) {
    return {
      id: `freshness-${input.sport}`,
      label,
      state: "degraded",
      detail: boardBlockers[0] || payload.error || `freshness ${status}`,
      facts: { blockers: boardBlockers.join(",") || blockers.join(",") },
    };
  }

  if (blockers.length > 0 && blockers.every((b) => TRANSPORT_BLOCKERS.has(b))) {
    return {
      id: `freshness-${input.sport}`,
      label,
      state: "unknown",
      detail:
        "freshness transport failure — not classified as board degradation",
    };
  }

  return {
    id: `freshness-${input.sport}`,
    label,
    state: "unknown",
    detail: payload.error || `freshness status ${status || "unset"}`,
  };
}

export function rollupPanelState(states: OpsPanelState[]): OpsPanelState {
  if (states.includes("degraded")) return "degraded";
  if (states.includes("unknown")) return "unknown";
  if (states.includes("offline-expected")) return "offline-expected";
  if (states.length > 0 && states.every((s) => s === "ok")) return "ok";
  return "unknown";
}

export function classifyAllSportFreshness(
  input: Omit<FreshnessClassifyInput, "sport" | "payload"> & {
    payloads?: Partial<Record<OpsSport, NflDataFreshnessPayload | null>>;
  },
): OpsPanelItem[] {
  return OPS_SPORTS.map((sport) =>
    classifySportFreshness({
      sport,
      c10Holds: input.c10Holds,
      payload: input.payloads?.[sport],
    }),
  );
}
