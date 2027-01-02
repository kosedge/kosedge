import type { NflProductionReadiness } from "@/lib/nfl-production-readiness";
import type { CfbSeasonEngineStatus } from "@/lib/cfb-season-engine";
import type { OpsPanelItem, OpsSport } from "./types";
import { OPS_SPORTS } from "./types";

export type ModelHealthProbeKind =
  | "nfl-production-readiness"
  | "cfb-season-engine"
  | "none";

export const MODEL_HEALTH_PROBE_BY_SPORT: Record<
  OpsSport,
  ModelHealthProbeKind
> = {
  nfl: "nfl-production-readiness",
  cfb: "cfb-season-engine",
  mlb: "none",
  nba: "none",
  nhl: "none",
  wnba: "none",
  ncaam: "none",
};

export type ModelHealthClassifyInput = {
  sport: OpsSport;
  c10Holds: boolean;
  nfl?: NflProductionReadiness | null;
  cfb?: Pick<CfbSeasonEngineStatus, "engine_version" | "error"> | null;
};

/**
 * Model health from existing readiness / engine status shapes.
 * C10 + Railway-backed probe ⇒ OFFLINE-EXPECTED even if a cached payload
 * says go. Containment is not a verified pass.
 */
export function classifySportModelHealth(
  input: ModelHealthClassifyInput,
): OpsPanelItem {
  const probe = MODEL_HEALTH_PROBE_BY_SPORT[input.sport];
  const label = input.sport.toUpperCase();
  const railwayBacked = probe !== "none";

  if (probe === "none") {
    return {
      id: `model-${input.sport}`,
      label,
      state: "unknown",
      detail: "not wired — no readiness endpoint on web for this sport",
    };
  }

  if (input.c10Holds && railwayBacked) {
    return {
      id: `model-${input.sport}`,
      label,
      state: "offline-expected",
      detail: "C10 containment — Railway model-service not probed (not a pass)",
    };
  }

  if (probe === "nfl-production-readiness") {
    const nfl = input.nfl;
    if (!nfl) {
      return {
        id: `model-${input.sport}`,
        label,
        state: "unknown",
        detail: "NFL production-readiness probe returned no payload",
      };
    }
    if (nfl.status === "go") {
      return {
        id: `model-${input.sport}`,
        label,
        state: "ok",
        detail: "NFL production readiness go",
        facts: { sampleSize: nfl.sampleSize, clvOk: nfl.clvOk },
      };
    }
    if (nfl.status === "no-go") {
      return {
        id: `model-${input.sport}`,
        label,
        state: "degraded",
        detail: nfl.reasons[0] || nfl.error || "NFL production readiness no-go",
        facts: {
          sampleSize: nfl.sampleSize,
          reasons: nfl.reasons.join(",") || null,
        },
      };
    }
    return {
      id: `model-${input.sport}`,
      label,
      state: "unknown",
      detail: nfl.error || "NFL production readiness unknown",
    };
  }

  const cfb = input.cfb;
  if (!cfb) {
    return {
      id: `model-${input.sport}`,
      label,
      state: "unknown",
      detail: "CFB season-engine probe returned no payload",
    };
  }
  if (cfb.error) {
    return {
      id: `model-${input.sport}`,
      label,
      state: "degraded",
      detail: cfb.error,
    };
  }
  if (cfb.engine_version) {
    return {
      id: `model-${input.sport}`,
      label,
      state: "ok",
      detail: `CFB season engine ${cfb.engine_version}`,
    };
  }
  return {
    id: `model-${input.sport}`,
    label,
    state: "unknown",
    detail: "CFB season engine status missing engine_version",
  };
}

export function classifyAllModelHealth(
  input: Omit<ModelHealthClassifyInput, "sport">,
): OpsPanelItem[] {
  return OPS_SPORTS.map((sport) =>
    classifySportModelHealth({
      sport,
      c10Holds: input.c10Holds,
      nfl: input.nfl,
      cfb: input.cfb,
    }),
  );
}
