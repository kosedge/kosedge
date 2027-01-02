import type { OpsPanelItem, RailwayServiceId } from "./types";
import { RAILWAY_SERVICE_IDS } from "./types";

export const RAILWAY_SERVICE_LABELS: Record<RailwayServiceId, string> = {
  "model-service": "Railway model-service (api)",
  worker: "Railway worker",
  beat: "Railway beat",
  postgres: "Railway Postgres",
  redis: "Railway Redis",
};

export type WebPingResult = {
  reached: boolean;
  httpStatus: number | null;
  bodyOk: boolean;
  detail?: string;
};

export type RailwayProbeResult = {
  reached: boolean;
  httpStatus: number | null;
  bodyOk: boolean;
};

/**
 * Web ping is Vercel www, not Railway. A 200 + {ok:true} is a pass.
 */
export function classifyWebPing(result: WebPingResult | null): OpsPanelItem {
  if (!result || !result.reached) {
    return {
      id: "web-ping",
      label: "Web /api/ping",
      state: "unknown",
      detail: result?.detail || "web ping did not complete",
    };
  }
  if (result.httpStatus === 200 && result.bodyOk) {
    return {
      id: "web-ping",
      label: "Web /api/ping",
      state: "ok",
      detail: "HTTP 200 ok",
      facts: { httpStatus: 200 },
    };
  }
  return {
    id: "web-ping",
    label: "Web /api/ping",
    state: "degraded",
    detail: result.detail || `HTTP ${result.httpStatus ?? "unknown"}`,
    facts: { httpStatus: result.httpStatus },
  };
}

/**
 * While C10 holds, every Railway service is OFFLINE-EXPECTED.
 * A live 200 must not become OK — containment is not a verified pass.
 *
 * After C10 is cleared, only model-service /health is probed. Worker,
 * beat, Postgres, and Redis have no public probe from web.
 */
export function classifyRailwayService(input: {
  id: RailwayServiceId;
  c10Holds: boolean;
  probe?: RailwayProbeResult | null;
}): OpsPanelItem {
  const label = RAILWAY_SERVICE_LABELS[input.id];

  if (input.c10Holds) {
    return {
      id: `railway-${input.id}`,
      label,
      state: "offline-expected",
      detail: "C10 containment — Railway expected offline (not a pass)",
    };
  }

  if (input.id !== "model-service") {
    return {
      id: `railway-${input.id}`,
      label,
      state: "unknown",
      detail: "no public health probe from web after C10 restore",
    };
  }

  const probe = input.probe;
  if (!probe || !probe.reached) {
    return {
      id: `railway-${input.id}`,
      label,
      state: "unknown",
      detail: "model-service /health not reached",
    };
  }
  if (probe.httpStatus === 200 && probe.bodyOk) {
    return {
      id: `railway-${input.id}`,
      label,
      state: "ok",
      detail: "HTTP 200 /health ok",
      facts: { httpStatus: 200 },
    };
  }
  return {
    id: `railway-${input.id}`,
    label,
    state: "degraded",
    detail: `HTTP ${probe.httpStatus ?? "unknown"}`,
    facts: { httpStatus: probe.httpStatus },
  };
}

export function classifyAllRailwayServices(input: {
  c10Holds: boolean;
  modelServiceProbe?: RailwayProbeResult | null;
}): OpsPanelItem[] {
  return RAILWAY_SERVICE_IDS.map((id) =>
    classifyRailwayService({
      id,
      c10Holds: input.c10Holds,
      probe: id === "model-service" ? input.modelServiceProbe : null,
    }),
  );
}

export function resolveWebPingUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const site = (env.SITE_URL || env.AUTH_URL || "https://www.kosedge.com")
    .trim()
    .replace(/\/$/, "");
  return `${site}/api/ping`;
}
