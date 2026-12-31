import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { CURRENT_PRO_INSIGHT_SLUGS } from "@/lib/insights/publishing";

const SCRIPT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../../scripts/ci/check-insights-pro-bodies.mjs",
);

type GuardResult = {
  ok: boolean;
  failExisting: boolean;
  currentSlugs: string[];
  scanned: Array<{ slug: string; longer: boolean; listed: boolean }>;
  warnings: string[];
  failures: string[];
};

type TsRecord = {
  slug: string;
  isPro?: boolean;
  sourceMdPath: string;
  attestationPath: string;
  bodyLen: number;
  teaserLen: number;
};

async function loadGuard() {
  return import(pathToFileURL(SCRIPT).href) as Promise<{
    CURRENT_PRO_INSIGHT_SLUGS: string[];
    scanContentProBodies: (
      root: string,
      opts?: { failExisting?: boolean },
    ) => GuardResult;
    scanRepoProBodies: (
      root: string,
      opts?: { failExisting?: boolean },
    ) => GuardResult;
    extractTsRecords: (text: string) => TsRecord[];
    extractTsProArticles: (text: string) => TsRecord[];
    extractTsProArticlesLegacy: (text: string) => TsRecord[];
  }>;
}

function fixtureRoot(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "insights-pro-body-"));
  mkdirSync(path.join(dir, "writers"), { recursive: true });
  return dir;
}

function miniRepo(): string {
  const root = mkdtempSync(path.join(tmpdir(), "insights-pro-repo-"));
  mkdirSync(path.join(root, "content", "writers"), { recursive: true });
  mkdirSync(path.join(root, "apps/web/lib/insights/content"), {
    recursive: true,
  });
  mkdirSync(path.join(root, "apps/web/lib/insights/publishing"), {
    recursive: true,
  });
  writeFileSync(
    path.join(root, "apps/web/lib/insights/content/desk-notes.ts"),
    "export const DESK_NOTES = [];\n",
    "utf8",
  );
  writeFileSync(
    path.join(root, "apps/web/lib/insights/content/doctrine.ts"),
    "export const DOCTRINE = [];\n",
    "utf8",
  );
  writeFileSync(
    path.join(root, "apps/web/lib/insights/publishing/registry.ts"),
    "export const INSIGHT_PUBLISH_REGISTRY = {};\n",
    "utf8",
  );
  return root;
}

const NEW_PRO_BODY =
  "A future commit must not add a new Pro body to this public repo. This paragraph is longer than the teaser on purpose.";

describe("Insights Pro body git-leak guard", () => {
  it("shares the explicit current Pro slug list with the publishing lib", async () => {
    const guard = await loadGuard();
    expect(guard.CURRENT_PRO_INSIGHT_SLUGS).toEqual([
      ...CURRENT_PRO_INSIGHT_SLUGS,
    ]);
  });

  it("warns only for listed current slugs by default", async () => {
    const guard = await loadGuard();
    const root = fixtureRoot();
    writeFileSync(
      path.join(root, "writers", "mlb-injury-reprice-logic.md"),
      `---
slug: mlb-injury-reprice-logic
tier: pro
teaser: short teaser
---

This body is longer than the teaser on purpose.
`,
      "utf8",
    );
    const result = guard.scanContentProBodies(root);
    expect(result.ok).toBe(true);
    expect(result.failures).toHaveLength(0);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings[0]).toContain("mlb-injury-reprice-logic");
  });

  it("fails a new Pro-marked file whose body is longer than its teaser", async () => {
    const guard = await loadGuard();
    const root = fixtureRoot();
    writeFileSync(
      path.join(root, "writers", "brand-new-pro-note.md"),
      `---
slug: brand-new-pro-note
tier: pro
teaser: short
---

A future commit must not add a new Pro body to this public repo.
`,
      "utf8",
    );
    const result = guard.scanContentProBodies(root);
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.includes("brand-new-pro-note"))).toBe(
      true,
    );
  });

  it("fails listed slugs too when failExisting is set", async () => {
    const guard = await loadGuard();
    const root = fixtureRoot();
    writeFileSync(
      path.join(root, "cbb-market-vs-power.md"),
      `---
slug: cbb-market-vs-power
tier: pro
teaser: x
---

body longer than teaser
`,
      "utf8",
    );
    const warned = guard.scanContentProBodies(root);
    expect(warned.ok).toBe(true);
    const strict = guard.scanContentProBodies(root, { failExisting: true });
    expect(strict.ok).toBe(false);
    expect(strict.failures.some((f) => f.includes("cbb-market-vs-power"))).toBe(
      true,
    );
  });

  it("passes Pro-marked files whose body is not longer than the teaser", async () => {
    const guard = await loadGuard();
    const root = fixtureRoot();
    writeFileSync(
      path.join(root, "teaser-only.md"),
      `---
slug: teaser-only-pro
tier: pro
teaser: This teaser is the whole public copy.
---
`,
      "utf8",
    );
    const result = guard.scanContentProBodies(root);
    expect(result.ok).toBe(true);
    expect(result.failures).toHaveLength(0);
    expect(result.warnings).toHaveLength(0);
  });

  it("ignores files that are not marked Pro", async () => {
    const guard = await loadGuard();
    const root = fixtureRoot();
    writeFileSync(
      path.join(root, "free-essay.md"),
      `---
slug: free-essay
tier: free
teaser: short
---

A long free body is allowed in this public repo.
`,
      "utf8",
    );
    const result = guard.scanContentProBodies(root);
    expect(result.scanned).toHaveLength(0);
    expect(result.ok).toBe(true);
  });

  it("passes the repo content/ tree in warn-only mode (no new Pro bodies)", async () => {
    const guard = await loadGuard();
    const contentRoot = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../../../../../content",
    );
    const result = guard.scanContentProBodies(contentRoot);
    expect(result.ok).toBe(true);
  });

  it("passes the real repo catalog/registry in warn-only mode", async () => {
    const guard = await loadGuard();
    const repoRoot = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../../../../../",
    );
    const result = guard.scanRepoProBodies(repoRoot);
    expect(result.ok).toBe(true);
    expect(
      result.scanned.some((s) => s.slug === "mlb-injury-reprice-logic"),
    ).toBe(true);
  });

  it("fails a new Pro body added via the TypeScript catalog", async () => {
    const guard = await loadGuard();
    const root = miniRepo();
    writeFileSync(
      path.join(root, "apps/web/lib/insights/content/desk-notes.ts"),
      `export const DESK_NOTES = [
  {
    slug: "brand-new-catalog-pro",
    kind: "desk-note",
    title: "New catalog Pro",
    updatedAt: "2026-12-31",
    tier: "pro",
    teaser: "short",
    bottomLine: "${NEW_PRO_BODY}",
    keyPoints: ["secret catalog key point"],
    sections: [{ heading: "Body", blocks: ["${NEW_PRO_BODY}"] }],
    whatToDo: [{ text: "Hide this." }],
  },
];
`,
      "utf8",
    );
    const result = guard.scanRepoProBodies(root);
    expect(result.ok).toBe(false);
    expect(
      result.failures.some((f) => f.includes("brand-new-catalog-pro")),
    ).toBe(true);
  });

  it("fails a new Pro body added via the publish registry", async () => {
    const guard = await loadGuard();
    const root = miniRepo();
    writeFileSync(
      path.join(root, "apps/web/lib/insights/publishing/registry.ts"),
      `export const INSIGHT_PUBLISH_REGISTRY = {
  "brand-new-registry-pro": {
    slug: "brand-new-registry-pro",
    kind: "desk-note",
    state: "published",
    tier: "pro",
    teaser: "short",
    bottomLine: "${NEW_PRO_BODY}",
    keyPoints: ["registry secret"],
    sections: [{ heading: "Body", blocks: ["${NEW_PRO_BODY}"] }],
  },
};
`,
      "utf8",
    );
    const result = guard.scanRepoProBodies(root);
    expect(result.ok).toBe(false);
    expect(
      result.failures.some((f) => f.includes("brand-new-registry-pro")),
    ).toBe(true);
  });

  it("fails a new Pro body in a file a Pro registry record links to", async () => {
    const guard = await loadGuard();
    const root = miniRepo();
    writeFileSync(
      path.join(root, "content/writers/linked-new-pro.md"),
      `# Linked Pro body\n\n${NEW_PRO_BODY}\n`,
      "utf8",
    );
    writeFileSync(
      path.join(root, "apps/web/lib/insights/publishing/registry.ts"),
      `export const INSIGHT_PUBLISH_REGISTRY = {
  "brand-new-linked-pro": {
    slug: "brand-new-linked-pro",
    tier: "pro",
    sourceMdPath: "content/writers/linked-new-pro.md",
  },
};
`,
      "utf8",
    );
    const result = guard.scanRepoProBodies(root);
    expect(result.ok).toBe(false);
    expect(
      result.failures.some((f) => f.includes("brand-new-linked-pro")),
    ).toBe(true);
  });

  it("fails a new frontmatter-less Pro markdown file", async () => {
    const guard = await loadGuard();
    const root = miniRepo();
    writeFileSync(
      path.join(root, "content/writers/no-frontmatter-pro.md"),
      `slug: brand-new-fm-less-pro
tier: pro
teaser: short

${NEW_PRO_BODY}
`,
      "utf8",
    );
    const result = guard.scanRepoProBodies(root);
    expect(result.ok).toBe(false);
    expect(
      result.failures.some((f) => f.includes("brand-new-fm-less-pro")),
    ).toBe(true);
  });

  it("fails a new isPro-only markdown file", async () => {
    const guard = await loadGuard();
    const root = miniRepo();
    writeFileSync(
      path.join(root, "content/writers/ispro-only.md"),
      `---
slug: brand-new-ispro-only
isPro: true
teaser: short
---

${NEW_PRO_BODY}
`,
      "utf8",
    );
    const result = guard.scanRepoProBodies(root);
    expect(result.ok).toBe(false);
    expect(
      result.failures.some((f) => f.includes("brand-new-ispro-only")),
    ).toBe(true);
  });

  it("fails a new Pro body in a JSON array", async () => {
    const guard = await loadGuard();
    const root = miniRepo();
    mkdirSync(path.join(root, "content/insights"), { recursive: true });
    writeFileSync(
      path.join(root, "content/insights/new-pro-array.json"),
      JSON.stringify([
        {
          slug: "brand-new-json-array-pro",
          tier: "pro",
          teaser: "short",
          bottomLine: NEW_PRO_BODY,
          body: NEW_PRO_BODY,
        },
      ]),
      "utf8",
    );
    const result = guard.scanRepoProBodies(root);
    expect(result.ok).toBe(false);
    expect(
      result.failures.some((f) => f.includes("brand-new-json-array-pro")),
    ).toBe(true);
  });

  it("fails Riley's free-empty-link + new Pro linked frontmatter-less .md (old parser misses it)", async () => {
    const guard = await loadGuard();
    const root = miniRepo();
    writeFileSync(path.join(root, "content/writers/empty-free.md"), "", "utf8");
    writeFileSync(
      path.join(root, "content/writers/regate-pro.md"),
      `# Frontmatter-less Pro body\n\n${NEW_PRO_BODY}\n`,
      "utf8",
    );
    const registry = `export const INSIGHT_PUBLISH_REGISTRY = {
  "process-over-outcomes": {
    slug: "process-over-outcomes",
    kind: "doctrine",
    state: "published",
    tier: "free",
    sourceMdPath: "content/writers/empty-free.md",
  },
  "brand-new-regate-pro": {
    slug: "brand-new-regate-pro",
    kind: "desk-note",
    state: "published",
    tier: "pro",
    sourceMdPath: "content/writers/regate-pro.md",
  },
};
`;
    writeFileSync(
      path.join(root, "apps/web/lib/insights/publishing/registry.ts"),
      registry,
      "utf8",
    );

    const old = guard.extractTsProArticlesLegacy(registry);
    expect(old).toHaveLength(1);
    expect(old[0]?.slug).toBe("process-over-outcomes");
    expect(old[0]?.sourceMdPath).toBe("content/writers/empty-free.md");
    expect(old.some((r) => r.slug === "brand-new-regate-pro")).toBe(false);
    expect(
      old.some((r) => r.sourceMdPath === "content/writers/regate-pro.md"),
    ).toBe(false);

    const result = guard.scanRepoProBodies(root);
    expect(result.ok).toBe(false);
    expect(
      result.failures.some((f) => f.includes("brand-new-regate-pro")),
    ).toBe(true);
  });

  it("classifies Process Over Outcomes as free on the real registry", async () => {
    const guard = await loadGuard();
    const registryPath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../../../../../apps/web/lib/insights/publishing/registry.ts",
    );
    const text = readFileSync(registryPath, "utf8");
    const records = guard.extractTsRecords(text);
    const poo = records.find((r) => r.slug === "process-over-outcomes");
    expect(poo).toBeTruthy();
    expect(poo?.isPro).toBe(false);
    const repoRoot = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../../../../../",
    );
    const scanned = guard.scanRepoProBodies(repoRoot);
    expect(
      scanned.scanned.some((s) => s.slug === "process-over-outcomes"),
    ).toBe(false);
  });

  it("fails when only the second of two Pro records links a new body", async () => {
    const guard = await loadGuard();
    const root = miniRepo();
    writeFileSync(
      path.join(root, "content/writers/second-pro.md"),
      `# Second Pro body\n\n${NEW_PRO_BODY}\n`,
      "utf8",
    );
    writeFileSync(
      path.join(root, "apps/web/lib/insights/publishing/registry.ts"),
      `export const INSIGHT_PUBLISH_REGISTRY = {
  "pro-first-no-link": {
    slug: "pro-first-no-link",
    tier: "pro",
  },
  "pro-second-linked": {
    slug: "pro-second-linked",
    tier: "pro",
    sourceMdPath: "content/writers/second-pro.md",
  },
};
`,
      "utf8",
    );
    const result = guard.scanRepoProBodies(root);
    expect(result.ok).toBe(false);
    expect(result.failures.some((f) => f.includes("pro-second-linked"))).toBe(
      true,
    );
  });
});
