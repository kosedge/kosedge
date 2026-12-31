import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { CURRENT_PRO_INSIGHT_SLUGS } from "@/lib/insights/publishing";

const SCRIPT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../../scripts/ci/check-insights-pro-bodies.mjs",
);

async function loadGuard() {
  return import(pathToFileURL(SCRIPT).href) as Promise<{
    CURRENT_PRO_INSIGHT_SLUGS: string[];
    scanContentProBodies: (
      root: string,
      opts?: { failExisting?: boolean },
    ) => {
      ok: boolean;
      failExisting: boolean;
      currentSlugs: string[];
      scanned: Array<{ slug: string; longer: boolean; listed: boolean }>;
      warnings: string[];
      failures: string[];
    };
  }>;
}

function fixtureRoot(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "insights-pro-body-"));
  mkdirSync(path.join(dir, "writers"), { recursive: true });
  return dir;
}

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
});
