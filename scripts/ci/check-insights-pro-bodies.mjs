#!/usr/bin/env node
/**
 * Git-leak guard for Pro Insights bodies under content/.
 *
 * Fails when a file marked Pro (tier: pro / "tier": "pro") has a body
 * longer than its teaser — unless the slug is on the explicit current
 * list AND --fail-existing is off (the default: warn-only for those).
 *
 * Does not delete or move existing catalog copy. History rewrite is a
 * separate owner decision. Does not walk data/.
 *
 * Usage:
 *   node scripts/ci/check-insights-pro-bodies.mjs
 *   node scripts/ci/check-insights-pro-bodies.mjs --fail-existing
 *   node scripts/ci/check-insights-pro-bodies.mjs --root /tmp/fixture
 *
 * Env: INSIGHTS_PRO_BODY_FAIL_EXISTING=1 is the same as --fail-existing.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Must match apps/web/lib/insights/publishing/pro-body-source.ts */
export const CURRENT_PRO_INSIGHT_SLUGS = [
  "mlb-injury-reprice-logic",
  "nba-process-note-thin-slate",
  "cbb-market-vs-power",
];

const CURRENT_SET = new Set(CURRENT_PRO_INSIGHT_SLUGS);
const TEXT_EXT = new Set([".md", ".mdx", ".json", ".yml", ".yaml", ".txt"]);
const SKIP_DIR_NAMES = new Set(["node_modules", ".git", "data"]);

function repoRootFromHere() {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../..");
}

function extOf(filePath) {
  const base = filePath.replace(/\\/g, "/");
  const i = base.lastIndexOf(".");
  if (i < 0) return "";
  return base.slice(i).toLowerCase();
}

function slugFromPath(filePath) {
  const base = filePath.replace(/\\/g, "/").split("/").pop() ?? "";
  return base.replace(/\.(md|mdx|json|yml|yaml|txt)$/i, "");
}

function extractFrontMatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) return { matter: "", body: text };
  return { matter: m[1], body: m[2] };
}

function yamlValue(block, key) {
  const re = new RegExp(`^${key}:\\s*(.*)$`, "im");
  const m = block.match(re);
  if (!m) return "";
  return m[1].trim().replace(/^['"]|['"]$/g, "");
}

function isMarkedPro(text) {
  if (/(^|\n)\s*tier:\s*["']?pro["']?\s*($|\n)/i.test(text)) return true;
  if (/"tier"\s*:\s*"pro"/i.test(text)) return true;
  if (/(^|\n)\s*audience:\s*["']?pro["']?\s*($|\n)/i.test(text)) return true;
  return false;
}

function jsonBodyLength(parsed) {
  const chunks = [];
  for (const key of ["body", "content", "keyPoints", "sections", "whatToDo"]) {
    if (parsed[key] == null) continue;
    chunks.push(
      typeof parsed[key] === "string"
        ? parsed[key]
        : JSON.stringify(parsed[key]),
    );
  }
  return chunks.join("\n").trim().length;
}

function measureProFile(filePath, text) {
  const slugFromFile = slugFromPath(filePath);
  const ext = extOf(filePath);
  let slug = slugFromFile;
  let teaser = "";
  let bodyLen = 0;

  if (ext === ".json") {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return null;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    if (typeof parsed.slug === "string" && parsed.slug.trim()) {
      slug = parsed.slug.trim();
    }
    teaser = typeof parsed.teaser === "string" ? parsed.teaser : "";
    bodyLen = jsonBodyLength(parsed);
    return { slug, teaserLen: teaser.trim().length, bodyLen };
  }

  const { matter, body } = extractFrontMatter(text);
  const block = matter || text;
  const fmSlug = yamlValue(block, "slug");
  if (fmSlug) slug = fmSlug;
  teaser = yamlValue(block, "teaser");
  bodyLen = body.trim().length;
  if (bodyLen === 0 && !matter) {
    // No front matter: treat everything after a teaser line as body.
    const lines = text.split(/\r?\n/);
    const teaserLine = lines.find((l) => /^\s*teaser:/i.test(l));
    bodyLen = text.trim().length;
    if (teaserLine) {
      bodyLen = Math.max(0, text.trim().length - teaser.trim().length);
    }
  }
  return { slug, teaserLen: teaser.trim().length, bodyLen };
}

function walkFiles(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    if (SKIP_DIR_NAMES.has(entry.name)) continue;
    const full = join(dir, entry.name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      walkFiles(full, out);
      continue;
    }
    if (!st.isFile()) continue;
    if (!TEXT_EXT.has(extOf(entry.name))) continue;
    out.push(full);
  }
  return out;
}

/**
 * @param {string} contentRoot absolute path to content/
 * @param {{ failExisting?: boolean }} [opts]
 */
export function scanContentProBodies(contentRoot, opts = {}) {
  const failExisting = Boolean(opts.failExisting);
  const warnings = [];
  const failures = [];
  const scanned = [];

  const files = walkFiles(contentRoot);
  for (const full of files) {
    let text;
    try {
      text = readFileSync(full, "utf8");
    } catch {
      continue;
    }
    if (!isMarkedPro(text)) continue;
    const measured = measureProFile(full, text);
    if (!measured) continue;
    const rel = relative(contentRoot, full).replace(/\\/g, "/");
    const longer = measured.bodyLen > measured.teaserLen;
    const row = {
      file: rel,
      slug: measured.slug,
      bodyLen: measured.bodyLen,
      teaserLen: measured.teaserLen,
      longer,
      listed: CURRENT_SET.has(measured.slug),
    };
    scanned.push(row);
    if (!longer) continue;
    const msg = `${rel} (slug=${measured.slug}) Pro body length ${measured.bodyLen} > teaser ${measured.teaserLen}`;
    if (row.listed && !failExisting) {
      warnings.push(msg);
    } else {
      failures.push(msg);
    }
  }

  return {
    ok: failures.length === 0,
    failExisting,
    currentSlugs: [...CURRENT_PRO_INSIGHT_SLUGS],
    scanned,
    warnings,
    failures,
  };
}

export function parseArgs(argv) {
  const args = { failExisting: false, root: null, json: false };
  if (
    process.env.INSIGHTS_PRO_BODY_FAIL_EXISTING === "1" ||
    process.env.INSIGHTS_PRO_BODY_FAIL_EXISTING === "true"
  ) {
    args.failExisting = true;
  }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--fail-existing") args.failExisting = true;
    else if (a === "--json") args.json = true;
    else if (a === "--root") {
      args.root = argv[i + 1] ?? null;
      i += 1;
    }
  }
  return args;
}

function main(argv) {
  const args = parseArgs(argv);
  const root = resolve(args.root ?? join(repoRootFromHere(), "content"));
  const result = scanContentProBodies(root, {
    failExisting: args.failExisting,
  });
  if (args.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else {
    console.log(
      `Insights Pro body guard: scanned ${result.scanned.length} Pro-marked file(s) under ${root}`,
    );
    for (const w of result.warnings) {
      console.warn(`WARN: ${w} (listed current slug; warn-only)`);
    }
    for (const f of result.failures) {
      console.error(`FAIL: ${f}`);
    }
    if (result.ok) {
      console.log("Insights Pro body guard passed.");
    }
  }
  process.exit(result.ok ? 0 : 1);
}

const invoked = fileURLToPath(import.meta.url);
const entry = process.argv[1] ? resolve(process.argv[1]) : "";
if (entry && invoked === entry) {
  main(process.argv.slice(2));
}
