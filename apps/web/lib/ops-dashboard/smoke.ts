import type { OpsPanelItem } from "./types";

export type SmokeCheck = {
  name: string;
  passed: boolean;
};

export type SmokeRunSnapshot = {
  conclusion: "success" | "failure" | "cancelled" | "skipped" | "unknown";
  htmlUrl: string | null;
  runAt: string | null;
  /** Failed checks remain listed until a later run is green. */
  checks: SmokeCheck[];
  source: "github-actions" | "fixture" | "none";
};

export type SmokeAdapter = {
  loadLatest(): Promise<SmokeRunSnapshot>;
};

export function classifySmoke(run: SmokeRunSnapshot): OpsPanelItem {
  const failures = run.checks.filter((c) => !c.passed).map((c) => c.name);

  if (run.source === "none" || run.conclusion === "unknown") {
    return {
      id: "smoke",
      label: "Production smoke",
      state: "unknown",
      detail: "latest production-smoke result not available",
      facts: {
        source: run.source,
        htmlUrl: run.htmlUrl,
        failures: failures.join(",") || null,
      },
    };
  }

  if (run.conclusion === "cancelled" || run.conclusion === "skipped") {
    return {
      id: "smoke",
      label: "Production smoke",
      state: "unknown",
      detail: `latest run ${run.conclusion}`,
      facts: {
        htmlUrl: run.htmlUrl,
        runAt: run.runAt,
        failures: failures.join(",") || null,
      },
    };
  }

  if (run.conclusion === "failure" || failures.length > 0) {
    return {
      id: "smoke",
      label: "Production smoke",
      state: "degraded",
      detail:
        failures.length > 0
          ? `failed: ${failures.join(", ")}`
          : "latest production-smoke run failed",
      facts: {
        htmlUrl: run.htmlUrl,
        runAt: run.runAt,
        failures: failures.join(",") || "production-smoke failed",
      },
    };
  }

  return {
    id: "smoke",
    label: "Production smoke",
    state: "ok",
    detail: "latest production-smoke run passed",
    facts: { htmlUrl: run.htmlUrl, runAt: run.runAt, failures: null },
  };
}

export function unavailableSmokeRun(): SmokeRunSnapshot {
  return {
    conclusion: "unknown",
    htmlUrl: null,
    runAt: null,
    checks: [],
    source: "none",
  };
}

type GithubRun = {
  html_url?: string;
  conclusion?: string | null;
  status?: string;
  created_at?: string;
  id?: number;
};

type GithubJob = {
  name?: string;
  conclusion?: string | null;
};

function mapConclusion(
  raw: string | null | undefined,
): SmokeRunSnapshot["conclusion"] {
  if (raw === "success") return "success";
  if (raw === "failure" || raw === "timed_out") return "failure";
  if (raw === "cancelled") return "cancelled";
  if (raw === "skipped" || raw === "neutral") return "skipped";
  return "unknown";
}

/**
 * Latest production-smoke workflow run. Optional GITHUB_TOKEN / OPS_GITHUB_TOKEN
 * (names only — values never logged or returned). Public repo may work without.
 */
export async function fetchGithubProductionSmoke(
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SmokeRunSnapshot> {
  const repo = (env.OPS_GITHUB_REPO || "kosedge/kosedge").trim();
  const token = (env.OPS_GITHUB_TOKEN || env.GITHUB_TOKEN || "").trim();
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "kosedge-ops-dashboard",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const runsUrl = `https://api.github.com/repos/${repo}/actions/workflows/production-smoke.yml/runs?per_page=1`;
    const res = await fetchImpl(runsUrl, {
      headers,
      cache: "no-store",
    });
    if (!res.ok) {
      return unavailableSmokeRun();
    }
    const body = (await res.json()) as { workflow_runs?: GithubRun[] };
    const run = body.workflow_runs?.[0];
    if (!run) return unavailableSmokeRun();

    const checks: SmokeCheck[] = [];
    if (typeof run.id === "number") {
      try {
        const jobsRes = await fetchImpl(
          `https://api.github.com/repos/${repo}/actions/runs/${run.id}/jobs`,
          { headers, cache: "no-store" },
        );
        if (jobsRes.ok) {
          const jobsBody = (await jobsRes.json()) as { jobs?: GithubJob[] };
          for (const job of jobsBody.jobs ?? []) {
            const name = job.name?.trim();
            if (!name) continue;
            checks.push({
              name,
              passed: job.conclusion === "success",
            });
          }
        }
      } catch {
        // Jobs are optional; conclusion still classifies the run.
      }
    }

    return {
      conclusion: mapConclusion(run.conclusion),
      htmlUrl: typeof run.html_url === "string" ? run.html_url : null,
      runAt: typeof run.created_at === "string" ? run.created_at : null,
      checks,
      source: "github-actions",
    };
  } catch {
    return unavailableSmokeRun();
  }
}

export function fixtureSmokeAdapter(run: SmokeRunSnapshot): SmokeAdapter {
  return { loadLatest: async () => run };
}

export function githubSmokeAdapter(
  fetchImpl: typeof fetch = fetch,
): SmokeAdapter {
  return {
    loadLatest: () => fetchGithubProductionSmoke(fetchImpl),
  };
}
