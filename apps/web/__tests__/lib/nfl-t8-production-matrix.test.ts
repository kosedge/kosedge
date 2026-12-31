/**
 * T8 production-backed matrix — real route handlers and pages.
 * Session/data mocked; cert gate is not mocked. Flag override is test-only.
 */
import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const publicFlagCell = vi.hoisted(() => ({ nfl: false, cfb: false }));

vi.mock("@/lib/cfb-edge-board-public", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/cfb-edge-board-public")>();
  return {
    ...actual,
    evaluateNflSubscriberForecastRelease: (
      input: Parameters<
        typeof actual.evaluateNflSubscriberForecastRelease
      >[0] = {},
    ) =>
      actual.evaluateNflSubscriberForecastRelease({
        ...input,
        publicEnabled: input.publicEnabled ?? publicFlagCell.nfl,
      }),
    evaluateCfbSubscriberForecastRelease: (
      input: Parameters<
        typeof actual.evaluateCfbSubscriberForecastRelease
      >[0] = {},
    ) =>
      actual.evaluateCfbSubscriberForecastRelease({
        ...input,
        publicEnabled: input.publicEnabled ?? publicFlagCell.cfb,
      }),
  };
});

vi.mock("@/lib/nfl-season-engine", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/nfl-season-engine")>();
  return {
    ...actual,
    fetchSeasonEngineStatus: vi.fn((...args: unknown[]) =>
      (
        actual.fetchSeasonEngineStatus as (
          ...inner: unknown[]
        ) => ReturnType<typeof actual.fetchSeasonEngineStatus>
      )(...args),
    ),
  };
});

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(async () => null),
}));
vi.mock("@/lib/db", () => ({
  prisma: { user: { findUnique: vi.fn() } },
}));
vi.mock("@/lib/auth/pro", () => ({
  getProAccessState: vi.fn(async () => "authorized"),
}));
vi.mock("@/lib/auth/internal-secret", () => ({
  gateEntitledOrInternalSecret: vi.fn(async () => null),
}));
vi.mock("@/lib/auth/staff", () => ({
  getStaffAccessState: vi.fn(async () => "unauthorized"),
}));
vi.mock("@/lib/auth/cron-secret", () => ({
  authorizeCron: () => false,
}));

import {
  GET as getLineCurve,
  POST as postLineCurve,
} from "@/app/api/line-curve/route";
import { POST as postLineCurveOptimize } from "@/app/api/line-curve/optimize/route";
import { GET as getNflStatus } from "@/app/api/nfl/season-engine/status/route";
import { GET as getNflTruePr } from "@/app/api/nfl/season-engine/true-pr/route";
import { POST as postNflSurvivor } from "@/app/api/nfl/season-engine/survivor/route";
import { POST as postNflSurvivorPlan } from "@/app/api/nfl/season-engine/survivor/plan/route";
import { POST as postNflSurvivorSuggest } from "@/app/api/nfl/season-engine/survivor/suggest-paths/route";
import { GET as getCfbStatus } from "@/app/api/cfb/season-engine/status/route";
import { POST as postCfbProjectGame } from "@/app/api/cfb/season-engine/project-game/route";
import { POST as postCfbSimulate } from "@/app/api/cfb/season-engine/simulate/route";
import { GET as getCfbPerformance } from "@/app/api/cfb/season-engine/performance/route";
import { GET as getCronWarm } from "@/app/api/cron/warm-page-data/route";
import { GET as getCronDesk } from "@/app/api/cron/desk-record-refresh/route";
import NflPropsBoardPage from "@/app/(pro)/pro/nfl/props/page";
import NflSurvivorPage from "@/app/(pro)/pro/nfl/survivor/page";
import PredictionMarketPage from "@/app/(pro)/pro/prediction-market/page";
import ExecutionPage from "@/app/(pro)/pro/[sport]/execution/page";
import NflOverviewPage from "@/app/(pro)/pro/nfl/overview/page";
import DeskRecordPage from "@/app/record/[sport]/page";
import NflWallChart2026Page from "@/app/wall-chart/nfl-2026/page";
import { resolveKeiGames } from "@/lib/resolve-kei-lines";
import {
  t8EvidenceCounts,
  t8MatrixCounts,
  t8ScanForecastPayload,
} from "@/lib/nfl-t8-uncertified-leak";
import {
  canonicalFootballCertManifestJson,
  sha256CanonicalHex,
  type FootballCertManifest,
} from "@/lib/football-cert-manifest";
import { fetchSeasonEngineStatus } from "@/lib/nfl-season-engine";
import { generateWeeklyReport } from "@/lib/retention/report";
import { defaultPrefsFor } from "@/lib/retention/prefs";
import { SYNTHETIC_NOW_ISO } from "@/lib/retention/synthetic-fixtures";

function reactText(node: unknown): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(reactText).join(" ");
  if (typeof node === "object" && "type" in (node as object)) {
    const el = node as {
      type?: unknown;
      props?: Record<string, unknown>;
    };
    const chunks: string[] = [];
    if (typeof el.type === "function") {
      const fn = el.type as { name?: string; displayName?: string };
      chunks.push(fn.displayName ?? fn.name ?? "");
      const src = Function.prototype.toString.call(el.type);
      if (!src.includes("useState") && !src.includes("use client")) {
        try {
          const rendered = (el.type as (p: unknown) => unknown)(el.props);
          if (
            rendered &&
            typeof (rendered as { then?: unknown }).then !== "function"
          ) {
            chunks.push(reactText(rendered));
          }
        } catch {
          /* client component */
        }
      }
    }
    if (el.props) {
      for (const value of Object.values(el.props))
        chunks.push(reactText(value));
    }
    return chunks.join(" ");
  }
  return "";
}

async function jsonOf(res: Response): Promise<unknown> {
  const text = await res.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

const FIXTURE_RUN_ID = "nfl-t8-handler-fixture-not-production";

function mintTestSigner() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const pub = publicKey
    .export({ type: "spki", format: "der" })
    .toString("base64");
  return {
    pub,
    signCanonical(canonical: string) {
      return sign(null, Buffer.from(canonical, "utf8"), privateKey).toString(
        "base64",
      );
    },
  };
}

function bindSignedNflCert(manifest: FootballCertManifest) {
  const signer = mintTestSigner();
  process.env.NFL_CERT_SIGNER_PUBKEY = signer.pub;
  process.env.NFL_CERT_MANIFEST = JSON.stringify(manifest);
  process.env.NFL_CERT_MANIFEST_SIG = signer.signCanonical(
    canonicalFootballCertManifestJson(manifest),
  );
}

describe("T8 production-backed leak matrix", () => {
  beforeEach(() => {
    publicFlagCell.nfl = false;
    publicFlagCell.cfb = false;
    delete process.env.NFL_CERT_SIGNER_PUBKEY;
    delete process.env.NFL_CERT_MANIFEST;
    delete process.env.NFL_CERT_MANIFEST_SIG;
    delete process.env.NFL_CERT_SERVED_ARTIFACT;
    delete process.env.CFB_CERT_SIGNER_PUBKEY;
    delete process.env.CFB_CERT_MANIFEST;
    delete process.env.CFB_CERT_MANIFEST_SIG;
    delete process.env.CFB_CERT_SERVED_ARTIFACT;
    vi.mocked(fetchSeasonEngineStatus).mockReset();
  });

  afterEach(() => {
    publicFlagCell.nfl = false;
    publicFlagCell.cfb = false;
  });

  it("separates DECLARED metadata from EXECUTED handler targets", () => {
    const declared = t8MatrixCounts();
    expect(declared).toEqual({ total: 95, pass: 95, finding: 0 });
    expect(t8EvidenceCounts()).toEqual({
      declared: 95,
      executed: 92,
      declaredOnly: 3,
    });
  });

  it("real APIs fail closed and do not paint forecast keys or PLAY/LEAN", async () => {
    const responses: Array<{ id: string; status: number; body: unknown }> = [];

    const lineGet = await getLineCurve(
      new Request("http://localhost/api/line-curve"),
    );
    responses.push({
      id: "api-line-curve-get",
      status: lineGet.status,
      body: await jsonOf(lineGet),
    });

    const linePost = await postLineCurve(
      new Request("http://localhost/api/line-curve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sport: "nfl" }),
      }),
    );
    responses.push({
      id: "api-line-curve-post",
      status: linePost.status,
      body: await jsonOf(linePost),
    });

    const optEmpty = await postLineCurveOptimize(
      new Request("http://localhost/api/line-curve/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    responses.push({
      id: "api-line-curve-optimize-empty",
      status: optEmpty.status,
      body: await jsonOf(optEmpty),
    });

    const optFootball = await postLineCurveOptimize(
      new Request("http://localhost/api/line-curve/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sport: "nba",
          legA: { snapshot: { sport: "nfl" }, model: { sport: "nfl" } },
          legB: { snapshot: { sport: "nba" }, model: { sport: "nba" } },
        }),
      }),
    );
    expect(optFootball.status).toBe(400);
    const optMixedBody = (await jsonOf(optFootball)) as { reason?: string };
    expect(optMixedBody.reason).toBe("sport_mismatch");
    expect(t8ScanForecastPayload(optMixedBody)).toEqual([]);

    for (const [id, handler, init] of [
      [
        "api-nfl-status",
        getNflStatus,
        new Request("http://localhost/api/nfl/season-engine/status"),
      ],
      [
        "api-nfl-true-pr",
        getNflTruePr,
        new Request("http://localhost/api/nfl/season-engine/true-pr"),
      ],
      [
        "api-cfb-status",
        getCfbStatus,
        new Request("http://localhost/api/cfb/season-engine/status"),
      ],
      [
        "api-cfb-performance",
        getCfbPerformance,
        new Request("http://localhost/api/cfb/season-engine/performance"),
      ],
    ] as const) {
      const res = await handler(init);
      responses.push({ id, status: res.status, body: await jsonOf(res) });
    }

    for (const [id, handler, body] of [
      ["api-nfl-survivor", postNflSurvivor, { week: 5, alreadyUsed: ["KC"] }],
      ["api-nfl-survivor-plan", postNflSurvivorPlan, { picks: {} }],
      ["api-nfl-survivor-suggest", postNflSurvivorSuggest, { picks: {} }],
      [
        "api-cfb-project-game",
        postCfbProjectGame,
        { homeTeam: "UGA", awayTeam: "CLEM" },
      ],
      ["api-cfb-simulate", postCfbSimulate, { nSims: 10 }],
    ] as const) {
      const res = await handler(
        new Request("http://localhost/api", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
      responses.push({ id, status: res.status, body: await jsonOf(res) });
    }

    const cronWarm = await getCronWarm(
      new Request("http://localhost/api/cron/warm-page-data"),
    );
    responses.push({
      id: "cron-warm",
      status: cronWarm.status,
      body: await jsonOf(cronWarm),
    });
    const cronDesk = await getCronDesk(
      new Request("http://localhost/api/cron/desk-record-refresh"),
    );
    responses.push({
      id: "cron-desk",
      status: cronDesk.status,
      body: await jsonOf(cronDesk),
    });

    for (const row of responses) {
      const leaks = t8ScanForecastPayload(row.body);
      expect(leaks, row.id).toEqual([]);
      if (row.id.startsWith("cron-")) {
        expect(row.status).toBe(401);
        continue;
      }
      expect(row.status, row.id).toBe(503);
      const body = row.body as { cert?: number; reason?: string };
      expect(body.cert, row.id).toBe(0);
    }
  });

  it("real pages render Coming Soon and omit PLAY/LEAN/spreads/edges", async () => {
    const trees: Array<{ id: string; text: string }> = [];
    trees.push({
      id: "pro-nfl-props",
      text: reactText(
        await NflPropsBoardPage({
          searchParams: Promise.resolve({}),
        }),
      ),
    });
    trees.push({
      id: "pro-nfl-survivor",
      text: reactText(await NflSurvivorPage()),
    });
    trees.push({
      id: "pro-prediction-market",
      text: reactText(
        await PredictionMarketPage({
          searchParams: Promise.resolve({}),
        }),
      ),
    });
    trees.push({
      id: "pro-nfl-execution",
      text: reactText(
        await ExecutionPage({ params: Promise.resolve({ sport: "nfl" }) }),
      ),
    });
    trees.push({
      id: "pro-nfl-overview",
      text: reactText(await NflOverviewPage()),
    });
    trees.push({
      id: "record-nfl",
      text: reactText(
        await DeskRecordPage({
          params: Promise.resolve({ sport: "nfl" }),
          searchParams: Promise.resolve({}),
        }),
      ),
    });
    trees.push({
      id: "wall-chart",
      text: reactText(NflWallChart2026Page()),
    });

    for (const row of trees) {
      const leaks = t8ScanForecastPayload(row.text);
      const playLean = row.text.match(/\b(PLAY|LEAN)\b/g) ?? [];
      if (row.id === "wall-chart") {
        expect(row.text).not.toMatch(/\b(PLAY|LEAN)\b/);
        expect(row.text.toLowerCase()).not.toContain("kei");
        continue;
      }
      expect(leaks, row.id).toEqual([]);
      expect(playLean, row.id).toEqual([]);
      expect(row.text.toLowerCase(), row.id).toContain("coming soon");
    }
  });

  it("resolveKeiGames returns no NFL/CFB lines while uncertified", async () => {
    expect(await resolveKeiGames("nfl")).toEqual([]);
    expect(await resolveKeiGames("cfb")).toEqual([]);
  });

  it("retention report omits uncertified forecast sections structurally", () => {
    const report = generateWeeklyReport({
      userId: "u-t8",
      watchlist: [
        {
          id: "wl-t8",
          userId: "u-t8",
          kind: "TEAM",
          sportKey: "cfb",
          targetId: "team_osu",
          label: "Ohio State",
          createdAt: SYNTHETIC_NOW_ISO,
          updatedAt: SYNTHETIC_NOW_ISO,
        },
      ],
      rules: [
        {
          id: "ar-t8",
          userId: "u-t8",
          kind: "LINE_MOVE",
          enabled: true,
          sportKey: "cfb",
          targetId: null,
          threshold: 1.5,
          leadMinutes: null,
          createdAt: SYNTHETIC_NOW_ISO,
          updatedAt: SYNTHETIC_NOW_ISO,
        },
      ],
      prefs: defaultPrefsFor("u-t8", new Date(SYNTHETIC_NOW_ISO)),
      now: SYNTHETIC_NOW_ISO,
    });
    expect(report.html).not.toContain("What would have fired");
    expect(report.html).not.toContain("Insights on your teams");
    expect(
      t8ScanForecastPayload(report.html).filter((h) => h.startsWith("token:")),
    ).toEqual([]);
    expect(report.previewHitCount).toBe(0);
  });

  it("POST line-curve 400s on sport mismatch, football, and optimize missing-on-leg", async () => {
    const mismatch = await postLineCurve(
      new Request("http://localhost/api/line-curve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sport: "nfl",
          snapshot: { sport: "cfb" },
          model: { sport: "nfl" },
        }),
      }),
    );
    expect(mismatch.status).toBe(400);
    expect((await jsonOf(mismatch)) as { reason?: string }).toMatchObject({
      reason: "sport_mismatch",
    });

    const football = await postLineCurve(
      new Request("http://localhost/api/line-curve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sport: "football" }),
      }),
    );
    expect(football.status).toBe(400);
    expect((await jsonOf(football)) as { reason?: string }).toMatchObject({
      reason: "sport_ambiguous",
    });

    const missing = await postLineCurveOptimize(
      new Request("http://localhost/api/line-curve/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sport: "nba",
          legA: { snapshot: {}, model: { sport: "nba" } },
          legB: { snapshot: { sport: "nba" }, model: { sport: "nba" } },
        }),
      }),
    );
    expect(missing.status).toBe(400);
    expect((await jsonOf(missing)) as { reason?: string }).toMatchObject({
      reason: "sport_missing_on_leg",
    });
  });

  it("handler positive control: valid signed cert + flag paints hashed payload", async () => {
    publicFlagCell.nfl = true;
    const fixture = {
      engine_version: FIXTURE_RUN_ID,
      ready: true,
      season: 2024,
    };
    vi.mocked(fetchSeasonEngineStatus).mockResolvedValue(
      fixture as Awaited<ReturnType<typeof fetchSeasonEngineStatus>>,
    );
    bindSignedNflCert({
      runId: FIXTURE_RUN_ID,
      artifactSha256: sha256CanonicalHex(fixture),
      certifiedAt: new Date().toISOString(),
      maxAgeHours: 168,
      signer: "ryan",
      sport: "nfl",
    });
    const res = await getNflStatus(
      new Request("http://localhost/api/nfl/season-engine/status"),
    );
    expect(res.status).toBe(200);
    const body = (await jsonOf(res)) as {
      engine_version?: string;
      cert?: number;
    };
    expect(body.engine_version).toBe(FIXTURE_RUN_ID);
    expect(body.cert).toBeUndefined();
    expect(t8ScanForecastPayload(body)).toEqual([]);
  });

  it("handler negative controls: payload mismatch, stale, future, bad signature, unbound", async () => {
    publicFlagCell.nfl = true;
    const fixture = {
      engine_version: FIXTURE_RUN_ID,
      ready: true,
      season: 2024,
    };
    vi.mocked(fetchSeasonEngineStatus).mockResolvedValue(
      fixture as Awaited<ReturnType<typeof fetchSeasonEngineStatus>>,
    );
    const statusReq = () =>
      getNflStatus(
        new Request("http://localhost/api/nfl/season-engine/status"),
      );

    process.env.NFL_CERT_SERVED_ARTIFACT = JSON.stringify(fixture);
    bindSignedNflCert({
      runId: FIXTURE_RUN_ID,
      artifactSha256: sha256CanonicalHex({ other: true }),
      certifiedAt: new Date().toISOString(),
      maxAgeHours: 168,
      signer: "ryan",
      sport: "nfl",
    });
    const mismatch = await statusReq();
    expect(mismatch.status).toBe(503);
    expect((await jsonOf(mismatch)) as { reason?: string }).toMatchObject({
      reason: "sha256_mismatch",
    });

    bindSignedNflCert({
      runId: FIXTURE_RUN_ID,
      artifactSha256: sha256CanonicalHex(fixture),
      certifiedAt: "2020-01-01T00:00:00.000Z",
      maxAgeHours: 1,
      signer: "ryan",
      sport: "nfl",
    });
    const stale = await statusReq();
    expect(stale.status).toBe(503);
    expect((await jsonOf(stale)) as { reason?: string }).toMatchObject({
      reason: "stale",
    });

    bindSignedNflCert({
      runId: FIXTURE_RUN_ID,
      artifactSha256: sha256CanonicalHex(fixture),
      certifiedAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      maxAgeHours: 168,
      signer: "ryan",
      sport: "nfl",
    });
    const future = await statusReq();
    expect(future.status).toBe(503);
    expect((await jsonOf(future)) as { reason?: string }).toMatchObject({
      reason: "future_certified_at",
    });

    const signer = mintTestSigner();
    process.env.NFL_CERT_SIGNER_PUBKEY = signer.pub;
    process.env.NFL_CERT_MANIFEST = JSON.stringify({
      runId: FIXTURE_RUN_ID,
      artifactSha256: sha256CanonicalHex(fixture),
      certifiedAt: new Date().toISOString(),
      maxAgeHours: 168,
      signer: "ryan",
      sport: "nfl",
    });
    process.env.NFL_CERT_MANIFEST_SIG = "not-a-real-signature";
    const badSig = await statusReq();
    expect(badSig.status).toBe(503);
    expect((await jsonOf(badSig)) as { reason?: string }).toMatchObject({
      reason: "invalid_signature",
    });

    delete process.env.NFL_CERT_SIGNER_PUBKEY;
    delete process.env.NFL_CERT_MANIFEST;
    delete process.env.NFL_CERT_MANIFEST_SIG;
    const unbound = await statusReq();
    expect(unbound.status).toBe(503);
    expect((await jsonOf(unbound)) as { reason?: string }).toMatchObject({
      reason: "missing_signer_key",
    });
  });
});
