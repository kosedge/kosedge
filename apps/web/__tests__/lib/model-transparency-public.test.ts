import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MODEL_TRANSPARENCY_CONTRACT,
  MODEL_TRANSPARENCY_DONT,
  MODEL_TRANSPARENCY_GLOSSARY,
  MODEL_TRANSPARENCY_SHOW,
} from "@/lib/model-transparency-hub";
import {
  LIMITATIONS_HREF,
  TRANSPARENCY_CLAIMS,
  assertPublicTransparencyCopySafe,
  claimsFor,
  publicTransparencyCopyBlob,
} from "@/lib/model-transparency-public";

const webRoot = join(__dirname, "../..");
const repoRoot = join(webRoot, "../..");

function readWeb(rel: string): string {
  return readFileSync(join(webRoot, rel), "utf8");
}

function readRepo(rel: string): string {
  return readFileSync(join(repoRoot, rel), "utf8");
}

const PAGE_FILES: Record<string, string> = {
  methodology: "app/methodology/page.tsx",
  limitations: "app/limitations/page.tsx",
  hub: "app/(pro)/pro/model-transparency/page.tsx",
};

describe("public model transparency copy", () => {
  it("has unique claim ids and a repo citation on every claim", () => {
    const ids = TRANSPARENCY_CLAIMS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const claim of TRANSPARENCY_CLAIMS) {
      expect(claim.cite.trim().length).toBeGreaterThan(0);
      expect(claim.text.trim().length).toBeGreaterThan(0);
      expect(claim.pages.length).toBeGreaterThan(0);
    }
  });

  it("does not publish performance figures or accuracy claims", () => {
    expect(() => assertPublicTransparencyCopySafe()).not.toThrow();
    const blob = [
      publicTransparencyCopyBlob(),
      MODEL_TRANSPARENCY_CONTRACT.map((r) => `${r.term} ${r.meaning}`).join(
        "\n",
      ),
      ...MODEL_TRANSPARENCY_SHOW.map((line) => line.text),
      ...MODEL_TRANSPARENCY_DONT.map((line) => line.text),
      ...MODEL_TRANSPARENCY_GLOSSARY.flatMap((e) =>
        e.lines.map((line) => line.text),
      ),
      readWeb(PAGE_FILES.methodology),
      readWeb(PAGE_FILES.limitations),
      readWeb(PAGE_FILES.hub),
    ].join("\n");
    expect(blob).not.toMatch(/held-out 2025/i);
    expect(blob).not.toMatch(/13-season/i);
    expect(blob).not.toMatch(/beats the market by/i);
    expect(blob).not.toMatch(/win rate of/i);
    expect(blob).not.toMatch(/ROI of/i);
    expect(blob).not.toMatch(/\b\d+(\.\d+)?%\s+accurate\b/i);
    expect(blob).toMatch(/pending independent validation/i);
    expect(blob).toContain(
      "Our NFL model has not yet passed independent validation; NFL edges stay off until it does.",
    );
    expect(blob).not.toMatch(/held out/i);
    expect(blob).not.toMatch(/held-out/i);
    expect(blob).not.toMatch(/sealed.?season/i);
    expect(blob).not.toMatch(/0\/8/);
    expect(blob).not.toMatch(/CERT\s*=\s*0/i);
    expect(blob).not.toMatch(/C-CONF-5/);
    expect(blob).not.toMatch(/C-LIM-7/);
  });

  it("pins every page claim id onto that page as data-claim", () => {
    for (const [page, rel] of Object.entries(PAGE_FILES)) {
      const src = readWeb(rel);
      for (const claim of claimsFor(
        page as "methodology" | "limitations" | "hub",
      )) {
        expect(src).toContain(`"${claim.id}"`);
      }
    }
  });

  it("strips the vegas holdout benchmark from the public hub", () => {
    const src = readWeb(PAGE_FILES.hub);
    expect(src).not.toContain("loadNflVegasBenchmarkReport");
    expect(src).not.toContain("results2025Holdout");
    expect(src).not.toContain("percentBetter");
    expect(src).toContain("VerifiedPerformanceRecords");
    expect(src).toContain(LIMITATIONS_HREF);
  });

  it("covers required public routes and header links", () => {
    const methodology = readWeb(PAGE_FILES.methodology);
    const limitations = readWeb(PAGE_FILES.limitations);
    const header = readWeb("components/layout/SiteHeader.tsx");
    expect(methodology).toContain("What confidence means");
    expect(methodology).toContain("Data sources");
    expect(methodology).toContain("Update cadence");
    expect(limitations).toContain("Confidence is not accuracy");
    expect(header).toContain('href="/limitations"');
    expect(header).toContain('href="/methodology"');
  });
});

describe("Riley Nash claim list", () => {
  it("lists every TRANSPARENCY_CLAIMS id and hub surface sentence", () => {
    const md = readRepo("docs/product/MODEL_TRANSPARENCY_CLAIMS_20261231.md");
    for (const claim of TRANSPARENCY_CLAIMS) {
      expect(md).toContain(claim.id);
      expect(md).toContain(claim.text);
      expect(md).toContain(claim.cite);
    }
    for (const row of MODEL_TRANSPARENCY_CONTRACT) {
      expect(md).toContain(row.term);
      expect(md).toContain(row.meaning);
      expect(md).toContain(row.cite);
    }
    for (const line of [
      ...MODEL_TRANSPARENCY_SHOW,
      ...MODEL_TRANSPARENCY_DONT,
    ]) {
      expect(md).toContain(line.text);
      expect(md).toContain(line.cite);
    }
    for (const entry of MODEL_TRANSPARENCY_GLOSSARY) {
      expect(md).toContain(entry.title);
      for (const line of entry.lines) {
        expect(md).toContain(line.text);
        expect(md).toContain(line.cite);
      }
    }
    expect(md).not.toContain("C-CONF-5");
    expect(md).not.toContain("C-LIM-7");
    expect(md).not.toMatch(/some seasons are held out/i);
  });
});
