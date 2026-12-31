import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));

const { assembleOpsSnapshot } = await import("@/lib/ops-dashboard/snapshot");
import type { OpsCollectors } from "@/lib/ops-dashboard/snapshot";
import { fixtureSmokeAdapter } from "@/lib/ops-dashboard/smoke";
import { notWiredSubscriptionAdapter } from "@/lib/ops-dashboard/subscription";

function collectors(overrides: Partial<OpsCollectors> = {}): OpsCollectors {
  return {
    c10Holds: true,
    pingWeb: async () => ({ reached: true, httpStatus: 200, bodyOk: true }),
    loadNflFreshness: async () => ({ status: "ok" }),
    loadNflReadiness: async () => ({
      status: "go",
      reasons: [],
      sampleSize: 16,
      clvOk: true,
    }),
    loadCfbEngine: async () => ({ engine_version: "cfb-v1" }),
    loadSubscription: async () => notWiredSubscriptionAdapter(),
    smoke: fixtureSmokeAdapter({
      conclusion: "failure",
      htmlUrl: "https://github.com/kosedge/kosedge/actions/runs/1",
      runAt: "2026-12-31T00:00:00Z",
      checks: [
        { name: "web ping", passed: true },
        { name: "railway health", passed: false },
      ],
      source: "fixture",
    }),
    probeModelServiceHealth: async () => ({
      reached: true,
      httpStatus: 200,
      bodyOk: true,
    }),
    sportAvailabilityProbesEnabled: false,
    ...overrides,
  };
}

describe("assembleOpsSnapshot", () => {
  it("never marks Railway as ok while C10 holds, even with a 200 probe", async () => {
    const snap = await assembleOpsSnapshot(collectors({ c10Holds: true }));
    expect(snap.c10Containment).toBe(true);
    const services = snap.panels.find((p) => p.id === "service-availability");
    const railway = services?.items.filter((i) => i.id.startsWith("railway-"));
    expect(railway?.length).toBeGreaterThan(0);
    expect(railway?.every((i) => i.state === "offline-expected")).toBe(true);
    expect(railway?.some((i) => i.state === "ok")).toBe(false);

    const freshnessNfl = snap.panels
      .find((p) => p.id === "freshness")
      ?.items.find((i) => i.id === "freshness-nfl");
    expect(freshnessNfl?.state).toBe("offline-expected");
  });

  it("keeps failed smoke checks visible", async () => {
    const snap = await assembleOpsSnapshot(collectors());
    const smoke = snap.panels.find((p) => p.id === "smoke");
    expect(smoke?.state).toBe("degraded");
    expect(smoke?.items[0]?.facts?.failures).toContain("railway health");
  });

  it("reports subscription as not wired when billing tables are absent", async () => {
    const snap = await assembleOpsSnapshot(collectors());
    const sub = snap.panels.find((p) => p.id === "subscription");
    expect(sub?.state).toBe("unknown");
    expect(sub?.summary).toMatch(/not wired/i);
  });

  it("marks web ping ok independently of Railway containment", async () => {
    const snap = await assembleOpsSnapshot(collectors({ c10Holds: true }));
    const web = snap.panels
      .find((p) => p.id === "service-availability")
      ?.items.find((i) => i.id === "web-ping");
    expect(web?.state).toBe("ok");
  });

  it("does not leak secret-shaped keys", async () => {
    const snap = await assembleOpsSnapshot(collectors());
    const json = JSON.stringify(snap);
    expect(json).not.toMatch(/sk_live_|INTERNAL_API_SECRET|gho_/);
  });

  it("reports per-sport customer KEI availability without probing by default", async () => {
    const probe = vi.fn();
    const snap = await assembleOpsSnapshot(
      collectors({
        c10Holds: true,
        sportAvailabilityProbesEnabled: false,
        probeCustomerKei: probe,
      }),
    );
    expect(probe).not.toHaveBeenCalled();
    const panel = snap.panels.find((p) => p.id === "customer-kei-availability");
    expect(panel).toBeTruthy();
    const nba = panel?.items.find((i) => i.id === "customer-kei-nba");
    const ncaam = panel?.items.find((i) => i.id === "customer-kei-ncaam");
    const nfl = panel?.items.find((i) => i.id === "customer-kei-nfl");
    expect(nba?.state).toBe("offline-expected");
    expect(nba?.state).not.toBe("ok");
    expect(ncaam?.state).toBe("ok");
    expect(nfl?.detail).toMatch(/Coming soon/i);
  });
});
