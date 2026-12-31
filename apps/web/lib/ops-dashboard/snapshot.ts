import { prisma } from "@/lib/db";
import { env } from "@/lib/config/env";
import { upstreamFetch, UPSTREAM_TIMEOUT_MS } from "@/lib/upstream-fetch";
import { fetchNflDataFreshness } from "@/lib/nfl-data-freshness";
import { fetchNflProductionReadiness } from "@/lib/nfl-production-readiness";
import { fetchCfbSeasonEngineStatus } from "@/lib/cfb-season-engine";
import { isC10ContainmentActive } from "./c10";
import { classifyAllSportFreshness, rollupPanelState } from "./freshness";
import { classifyAllModelHealth } from "./model-health";
import {
  classifyAllRailwayServices,
  classifyWebPing,
  resolveWebPingUrl,
  type RailwayProbeResult,
  type WebPingResult,
} from "./service-availability";
import {
  classifySubscription,
  loadSubscriptionActivity,
  type SubscriptionAdapterResult,
} from "./subscription";
import {
  classifySmoke,
  githubSmokeAdapter,
  type SmokeAdapter,
  type SmokeRunSnapshot,
} from "./smoke";
import { sanitizeOpsPayload } from "./sanitize";
import type { OpsPanel, OpsSnapshot, OpsSport } from "./types";
import {
  classifyAllCustomerKeiAvailability,
  isSportAvailabilityProbeEnabled,
  modelBackedCustomerKeiSports,
} from "./customer-kei-availability";

export type OpsCollectors = {
  c10Holds: boolean;
  pingWeb: () => Promise<WebPingResult>;
  loadNflFreshness: () => Promise<Awaited<
    ReturnType<typeof fetchNflDataFreshness>
  > | null>;
  loadNflReadiness: () => Promise<Awaited<
    ReturnType<typeof fetchNflProductionReadiness>
  > | null>;
  loadCfbEngine: () => Promise<Awaited<
    ReturnType<typeof fetchCfbSeasonEngineStatus>
  > | null>;
  loadSubscription: () => Promise<SubscriptionAdapterResult>;
  smoke: SmokeAdapter;
  probeModelServiceHealth: () => Promise<RailwayProbeResult | null>;
  /** Default-off. When false, customer KEI rows are classified without a network call. */
  sportAvailabilityProbesEnabled: boolean;
  probeCustomerKei?: (sport: OpsSport) => Promise<RailwayProbeResult | null>;
};

function bodyLooksHealthy(
  body: { ok?: unknown; status?: unknown },
  mode: "web-ping" | "health",
): boolean {
  if (mode === "web-ping") return body.ok === true;
  return body.ok === true || body.status === "ok";
}

async function pingJsonOk(
  url: string,
  timeoutMs: number,
  mode: "web-ping" | "health",
): Promise<{ reached: boolean; httpStatus: number | null; bodyOk: boolean }> {
  try {
    const res = await upstreamFetch(url, {
      cache: "no-store",
      timeoutMs,
    });
    const body = (await res.json().catch(() => ({}))) as {
      ok?: unknown;
      status?: unknown;
    };
    return {
      reached: true,
      httpStatus: res.status,
      bodyOk: res.ok && bodyLooksHealthy(body, mode),
    };
  } catch {
    return { reached: false, httpStatus: null, bodyOk: false };
  }
}

export function productionCollectors(
  envMap: NodeJS.ProcessEnv = process.env,
): OpsCollectors {
  const c10Holds = isC10ContainmentActive(envMap);
  return {
    c10Holds,
    pingWeb: async () => {
      const url = resolveWebPingUrl(envMap);
      const ping = await pingJsonOk(url, UPSTREAM_TIMEOUT_MS.fast, "web-ping");
      return {
        ...ping,
        detail: ping.reached ? undefined : "web ping timed out",
      };
    },
    loadNflFreshness: async () => {
      if (c10Holds) return null;
      return fetchNflDataFreshness();
    },
    loadNflReadiness: async () => {
      if (c10Holds) return null;
      return fetchNflProductionReadiness();
    },
    loadCfbEngine: async () => {
      if (c10Holds) return null;
      return fetchCfbSeasonEngineStatus();
    },
    loadSubscription: () => loadSubscriptionActivity(prisma),
    smoke: githubSmokeAdapter(),
    probeModelServiceHealth: async () => {
      if (c10Holds) return null;
      const base = env.MODEL_SERVICE_URL;
      if (!base) return { reached: false, httpStatus: null, bodyOk: false };
      const ping = await pingJsonOk(
        `${base.replace(/\/$/, "")}/health`,
        UPSTREAM_TIMEOUT_MS.fast,
        "health",
      );
      return ping;
    },
    sportAvailabilityProbesEnabled: isSportAvailabilityProbeEnabled(envMap),
    probeCustomerKei: async (sport) => {
      if (c10Holds) return null;
      if (!isSportAvailabilityProbeEnabled(envMap)) return null;
      const base = env.MODEL_SERVICE_URL;
      if (!base) return { reached: false, httpStatus: null, bodyOk: false };
      try {
        const res = await upstreamFetch(
          `${base.replace(/\/$/, "")}/${sport}/fair-lines`,
          { cache: "no-store", timeoutMs: UPSTREAM_TIMEOUT_MS.fast },
        );
        return {
          reached: true,
          httpStatus: res.status,
          // Reachability only — empty offseason JSON is still a 200.
          bodyOk: res.ok,
        };
      } catch {
        return { reached: false, httpStatus: null, bodyOk: false };
      }
    },
  };
}

function panel(
  id: string,
  title: string,
  items: OpsPanel["items"],
  summary: string,
): OpsPanel {
  return {
    id,
    title,
    state: rollupPanelState(items.map((i) => i.state)),
    summary,
    items,
  };
}

export async function assembleOpsSnapshot(
  collectors: OpsCollectors = productionCollectors(),
): Promise<OpsSnapshot> {
  const c10 = collectors.c10Holds;

  const [
    webPing,
    nflFreshness,
    nflReadiness,
    cfbEngine,
    subscription,
    smokeRun,
    railwayHealth,
  ] = await Promise.all([
    collectors.pingWeb().catch(() => null),
    collectors.loadNflFreshness().catch(() => null),
    collectors.loadNflReadiness().catch(() => null),
    collectors.loadCfbEngine().catch(() => null),
    collectors.loadSubscription().catch(
      (): SubscriptionAdapterResult => ({
        wired: false,
        reason: "not wired — billing adapter failed closed",
      }),
    ),
    collectors.smoke.loadLatest().catch(
      (): SmokeRunSnapshot => ({
        conclusion: "unknown",
        htmlUrl: null,
        runAt: null,
        checks: [],
        source: "none",
      }),
    ),
    collectors.probeModelServiceHealth().catch(() => null),
  ]);

  const probesEnabled = collectors.sportAvailabilityProbesEnabled;
  const keiProbes: Partial<Record<OpsSport, RailwayProbeResult | null>> = {};
  if (
    probesEnabled &&
    !c10 &&
    typeof collectors.probeCustomerKei === "function"
  ) {
    const sports = modelBackedCustomerKeiSports();
    const results = await Promise.all(
      sports.map((sport) =>
        collectors.probeCustomerKei!(sport).catch(() => null),
      ),
    );
    sports.forEach((sport, i) => {
      keiProbes[sport] = results[i];
    });
  }

  const freshnessItems = classifyAllSportFreshness({
    c10Holds: c10,
    payloads: { nfl: nflFreshness },
  });
  const modelItems = classifyAllModelHealth({
    c10Holds: c10,
    nfl: nflReadiness,
    cfb: cfbEngine,
  });
  const serviceItems = [
    classifyWebPing(webPing),
    ...classifyAllRailwayServices({
      c10Holds: c10,
      modelServiceProbe: railwayHealth,
    }),
  ];
  const subscriptionItem = classifySubscription(subscription);
  const smokeItem = classifySmoke(smokeRun);
  const customerKeiItems = classifyAllCustomerKeiAvailability({
    c10Holds: c10,
    probesEnabled,
    probes: keiProbes,
  });

  const snapshot: OpsSnapshot = {
    generatedAt: new Date().toISOString(),
    c10Containment: c10,
    panels: [
      panel(
        "freshness",
        "Data freshness",
        freshnessItems,
        c10
          ? "Railway-backed freshness is OFFLINE-EXPECTED while C10 holds"
          : "Per-sport freshness from existing web libraries",
      ),
      panel(
        "model-health",
        "Model health",
        modelItems,
        c10
          ? "Readiness endpoints not probed while C10 holds"
          : "NFL production-readiness + CFB season-engine status",
      ),
      panel(
        "service-availability",
        "Service availability",
        serviceItems,
        c10
          ? "Web ping evaluated; Railway is OFFLINE-EXPECTED (containment, not a pass)"
          : "Web ping + Railway model-service /health",
      ),
      panel(
        "customer-kei-availability",
        "Customer KEI availability",
        customerKeiItems,
        c10
          ? "Model-backed KEI (NBA/NHL/MLB/WNBA) is OFFLINE-EXPECTED while C10 holds. CBB is file-backed on web. Football is Coming soon."
          : probesEnabled
            ? "Live fair-lines probes on for model-backed sports (reachability only)"
            : "Live probes off. Model-backed KEI classified from architecture only.",
      ),
      panel(
        "subscription",
        "Subscription activity",
        [subscriptionItem],
        subscriptionItem.detail,
      ),
      panel("smoke", "Smoke status", [smokeItem], smokeItem.detail),
    ],
  };

  return sanitizeOpsPayload(snapshot);
}
