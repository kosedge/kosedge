/**
 * Per-sport customer KEI availability for the staff ops dashboard.
 *
 * Live probes are DEFAULT-OFF (OPS_SPORT_AVAILABILITY_PROBES must be exactly
 * "true"). Classification without a probe is architectural truth, not a
 * content-freshness pass. C10 containment is never a verified pass.
 *
 * This panel is internal. It does not change public pricing or marketing copy.
 */

import type { OpsPanelItem, OpsSport } from "./types";
import { OPS_SPORTS } from "./types";
import type { RailwayProbeResult } from "./service-availability";

export const CUSTOMER_KEI_BACKEND = {
  nba: "model-service",
  nhl: "model-service",
  mlb: "model-service",
  wnba: "model-service",
  ncaam: "static-json",
  nfl: "product-hold",
  cfb: "product-hold",
} as const satisfies Record<
  OpsSport,
  "model-service" | "static-json" | "product-hold"
>;

export type CustomerKeiBackend = (typeof CUSTOMER_KEI_BACKEND)[OpsSport];

/**
 * Fail-closed: probes run only when the env value is exactly "true"
 * (trim, case-insensitive). Unset, empty, garbage, and "false" stay off.
 */
export function isSportAvailabilityProbeEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const raw = env.OPS_SPORT_AVAILABILITY_PROBES;
  if (typeof raw !== "string") return false;
  return raw.trim().toLowerCase() === "true";
}

export type CustomerKeiClassifyInput = {
  sport: OpsSport;
  c10Holds: boolean;
  probesEnabled: boolean;
  probe?: RailwayProbeResult | null;
};

export function classifyCustomerKeiAvailability(
  input: CustomerKeiClassifyInput,
): OpsPanelItem {
  const backend = CUSTOMER_KEI_BACKEND[input.sport];
  const label = input.sport.toUpperCase();
  const id = `customer-kei-${input.sport}`;

  if (backend === "product-hold") {
    return {
      id,
      label,
      state: "unknown",
      detail:
        "Coming soon — product hold, not an incident. Public football numbers stay off.",
      facts: { backend, probed: false, railwayBacked: false },
    };
  }

  if (backend === "static-json") {
    return {
      id,
      label,
      state: "ok",
      detail:
        "CBB KEI is file-backed on web and does not call Railway. Not a content freshness pass.",
      facts: { backend, probed: false, railwayBacked: false },
    };
  }

  if (input.c10Holds) {
    return {
      id,
      label,
      state: "offline-expected",
      detail:
        "C10 containment — model-service KEI not probed (not a pass). Subscribers must not be shown live numbers.",
      facts: {
        backend,
        probed: false,
        railwayBacked: true,
        // Even a 200 probe is ignored while C10 holds.
        ignoredProbeHttp: input.probe?.httpStatus ?? null,
      },
    };
  }

  if (!input.probesEnabled) {
    return {
      id,
      label,
      state: "unknown",
      detail:
        "Live fair-lines probe off (OPS_SPORT_AVAILABILITY_PROBES is not true). Backend is Railway model-service.",
      facts: { backend, probed: false, railwayBacked: true },
    };
  }

  const probe = input.probe;
  if (!probe || !probe.reached) {
    return {
      id,
      label,
      state: "unknown",
      detail: "model-service fair-lines not reached",
      facts: { backend, probed: true, railwayBacked: true },
    };
  }

  if (probe.httpStatus === 200 && probe.bodyOk) {
    return {
      id,
      label,
      state: "ok",
      detail:
        "fair-lines endpoint reachable (HTTP 200). Not a content or freshness pass.",
      facts: {
        backend,
        probed: true,
        railwayBacked: true,
        httpStatus: 200,
      },
    };
  }

  return {
    id,
    label,
    state: "degraded",
    detail: `fair-lines HTTP ${probe.httpStatus ?? "unknown"}`,
    facts: {
      backend,
      probed: true,
      railwayBacked: true,
      httpStatus: probe.httpStatus,
    },
  };
}

export function classifyAllCustomerKeiAvailability(
  input: Omit<CustomerKeiClassifyInput, "sport"> & {
    probes?: Partial<Record<OpsSport, RailwayProbeResult | null>>;
  },
): OpsPanelItem[] {
  return OPS_SPORTS.map((sport) =>
    classifyCustomerKeiAvailability({
      sport,
      c10Holds: input.c10Holds,
      probesEnabled: input.probesEnabled,
      probe: input.probes?.[sport],
    }),
  );
}

export function modelBackedCustomerKeiSports(): OpsSport[] {
  return OPS_SPORTS.filter(
    (sport) => CUSTOMER_KEI_BACKEND[sport] === "model-service",
  );
}
