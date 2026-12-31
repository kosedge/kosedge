import { describe, expect, it, vi } from "vitest";
import {
  classifySmoke,
  fetchGithubProductionSmoke,
  fixtureSmokeAdapter,
  unavailableSmokeRun,
} from "@/lib/ops-dashboard/smoke";

describe("classifySmoke", () => {
  it("is unknown when no run is available", () => {
    expect(classifySmoke(unavailableSmokeRun()).state).toBe("unknown");
  });

  it("is ok when the latest run succeeded", () => {
    const item = classifySmoke({
      conclusion: "success",
      htmlUrl: "https://github.com/kosedge/kosedge/actions/runs/1",
      runAt: "2026-12-31T00:00:00Z",
      checks: [{ name: "web ping", passed: true }],
      source: "github-actions",
    });
    expect(item.state).toBe("ok");
    expect(item.facts?.failures).toBeNull();
  });

  it("is degraded and keeps failed checks visible", () => {
    const item = classifySmoke({
      conclusion: "failure",
      htmlUrl: "https://github.com/kosedge/kosedge/actions/runs/2",
      runAt: "2026-12-31T00:00:00Z",
      checks: [
        { name: "web ping", passed: true },
        { name: "railway health", passed: false },
        { name: "cfb teams", passed: false },
      ],
      source: "github-actions",
    });
    expect(item.state).toBe("degraded");
    expect(item.detail).toContain("railway health");
    expect(item.detail).toContain("cfb teams");
    expect(item.facts?.failures).toBe("railway health,cfb teams");
  });

  it("keeps failures visible even if conclusion is success but a check failed", () => {
    const item = classifySmoke({
      conclusion: "success",
      htmlUrl: null,
      runAt: null,
      checks: [{ name: "cfb teams", passed: false }],
      source: "fixture",
    });
    expect(item.state).toBe("degraded");
    expect(item.facts?.failures).toBe("cfb teams");
  });

  it("is unknown for cancelled runs", () => {
    const item = classifySmoke({
      conclusion: "cancelled",
      htmlUrl: null,
      runAt: null,
      checks: [],
      source: "github-actions",
    });
    expect(item.state).toBe("unknown");
  });
});

describe("fixtureSmokeAdapter", () => {
  it("returns the fixture run", async () => {
    const run = {
      conclusion: "failure" as const,
      htmlUrl: null,
      runAt: null,
      checks: [{ name: "web ping", passed: false }],
      source: "fixture" as const,
    };
    expect(await fixtureSmokeAdapter(run).loadLatest()).toEqual(run);
  });
});

describe("fetchGithubProductionSmoke", () => {
  it("does not put token values in the snapshot", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).includes("/runs?")) {
        return {
          ok: true,
          json: async () => ({
            workflow_runs: [
              {
                id: 9,
                html_url: "https://github.com/kosedge/kosedge/actions/runs/9",
                conclusion: "success",
                created_at: "2026-12-31T00:00:00Z",
              },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          jobs: [{ name: "www + Railway", conclusion: "success" }],
        }),
      };
    }) as unknown as typeof fetch;

    const run = await fetchGithubProductionSmoke(fetchImpl, {
      OPS_GITHUB_TOKEN: "gho_this_must_not_leak",
      OPS_GITHUB_REPO: "kosedge/kosedge",
    });
    expect(JSON.stringify(run)).not.toContain("gho_this_must_not_leak");
    expect(run.conclusion).toBe("success");
    expect(run.checks).toEqual([{ name: "www + Railway", passed: true }]);
  });

  it("returns unavailable on HTTP errors", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      json: async () => ({}),
    })) as unknown as typeof fetch;
    expect(await fetchGithubProductionSmoke(fetchImpl, {})).toEqual(
      unavailableSmokeRun(),
    );
  });
});
