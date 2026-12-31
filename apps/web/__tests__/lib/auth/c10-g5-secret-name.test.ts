import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = process.cwd();
const repoRoot = path.resolve(webRoot, "../..");

const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "data",
  ".next",
  "dist",
  "coverage",
  "__pycache__",
  ".turbo",
  "_archive",
  "__tests__",
  "tests",
]);

const CODE_EXT = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".py",
  ".sh",
  ".kt",
  ".yml",
  ".yaml",
]);

const FORBIDDEN = [
  "NEXT_PUBLIC_INTERNAL_API_SECRET",
  "x-internal-api-secret",
  "X-Internal-Api-Secret",
  "INTERNAL_API_KEY",
];

function walk(dir: string, acc: string[]): void {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue;
    const full = path.join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      walk(full, acc);
      continue;
    }
    if (CODE_EXT.has(path.extname(name))) acc.push(full);
  }
}

describe("G5 secret env-var NAME consistency (names only)", () => {
  it("web + model-service source use INTERNAL_API_SECRET / x-kosedge-secret", () => {
    const files: string[] = [];
    walk(path.join(repoRoot, "apps/web"), files);
    walk(path.join(repoRoot, "services/model-service"), files);

    const hits: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const alias of FORBIDDEN) {
        if (text.includes(alias)) {
          hits.push(`${path.relative(repoRoot, file)}: ${alias}`);
        }
      }
    }
    expect(hits).toEqual([]);

    const envSrc = readRelWeb("lib/config/env.ts");
    expect(envSrc).toContain("INTERNAL_API_SECRET");
    expect(envSrc).not.toContain("NEXT_PUBLIC_INTERNAL_API_SECRET");

    const guard = readFileSync(
      path.join(repoRoot, "services/model-service/src/ops_auth.py"),
      "utf8",
    );
    expect(guard).toContain('os.environ.get("INTERNAL_API_SECRET")');
    expect(guard).toContain("x-kosedge-secret");
  });

  it("closure callers send x-kosedge-secret via INTERNAL_API_SECRET (fail closed)", () => {
    const helper = readRelWeb("lib/auth/internal-secret-env.ts");
    expect(helper).toContain("INTERNAL_API_SECRET");
    expect(helper).toContain("x-kosedge-secret");

    const readiness = readRelWeb("lib/nfl-production-readiness.ts");
    expect(readiness).toContain("outboundInternalSecretHeaders");
    expect(readiness).toContain("internal-secret-env");

    const freshness = readRelWeb("lib/nfl-data-freshness.ts");
    expect(freshness).toContain("outboundInternalSecretHeaders");
    expect(freshness).toContain("internal_secret_not_configured");

    const exportPy = readRelWeb("scripts/export_kei_lines_nfl.py");
    expect(exportPy).toContain('os.environ.get("INTERNAL_API_SECRET")');
    expect(exportPy).toContain("x-kosedge-secret");
    expect(exportPy).toContain("fail-closed");
  });

  it("Android CBB widget does not embed INTERNAL_API_SECRET", () => {
    const widget = readFileSync(
      path.join(
        repoRoot,
        "apps/android-odds-widget/app/src/main/kotlin/com/kosedge/oddswidget/OddsWorker.kt",
      ),
      "utf8",
    );
    expect(widget).toContain("api/edge-board/ncaam/today");
    expect(widget).toContain("C10_GATE_B_CLOSURE_20261231.md");
    expect(widget).not.toMatch(/x-kosedge-secret\s*=/);
    expect(widget).not.toContain("process.env.INTERNAL_API_SECRET");
  });
});

function readRelWeb(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}
