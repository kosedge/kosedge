#!/usr/bin/env node
/**
 * Git-leak guard for Pro Insights bodies.
 *
 * Scans content/, the TypeScript catalog, the publish registry, and any
 * file a Pro registry record links to (including frontmatter-less .md,
 * isPro-only .md, and JSON arrays).
 *
 * Fails when a Pro body is longer than its teaser — unless the slug is
 * on the explicit current list AND --fail-existing is off (the default:
 * warn-only for those). Does not walk unused pillars (owner git-history
 * decision). Does not delete or move existing catalog copy.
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

export const CATALOG_REL_PATHS = [
  "apps/web/lib/insights/content/desk-notes.ts",
  "apps/web/lib/insights/content/doctrine.ts",
];
export const REGISTRY_REL_PATH = "apps/web/lib/insights/publishing/registry.ts";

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
  return base.replace(/\.(md|mdx|json|yml|yaml|txt|ts|tsx|js|mjs)$/i, "");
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
  if (/(^|\n)\s*isPro:\s*true\s*($|\n)/.test(text)) return true;
  if (/"isPro"\s*:\s*true/.test(text)) return true;
  return false;
}

function isProObject(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  if (obj.tier === "pro") return true;
  if (obj.isPro === true) return true;
  if (obj.audience === "pro") return true;
  return false;
}

function jsonBodyLength(parsed) {
  const chunks = [];
  for (const key of [
    "body",
    "content",
    "bottomLine",
    "keyPoints",
    "sections",
    "whatToDo",
  ]) {
    if (parsed[key] == null) continue;
    chunks.push(
      typeof parsed[key] === "string"
        ? parsed[key]
        : JSON.stringify(parsed[key]),
    );
  }
  return chunks.join("\n").trim().length;
}

function measureJsonObject(obj, fallbackSlug) {
  const slug =
    typeof obj.slug === "string" && obj.slug.trim()
      ? obj.slug.trim()
      : fallbackSlug;
  const teaser = typeof obj.teaser === "string" ? obj.teaser : "";
  return {
    slug,
    teaserLen: teaser.trim().length,
    bodyLen: jsonBodyLength(obj),
  };
}

function matchPair(text, openIdx, openChar, closeChar) {
  let depth = 0;
  let inStr = false;
  let quote = "";
  let escape = false;
  for (let i = openIdx; i < text.length; i += 1) {
    const c = text[i];
    if (inStr) {
      if (escape) {
        escape = false;
        continue;
      }
      if (c === "\\") {
        escape = true;
        continue;
      }
      if (c === quote) inStr = false;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      inStr = true;
      quote = c;
      continue;
    }
    if (c === openChar) depth += 1;
    else if (c === closeChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function extractQuotedField(block, key) {
  const re = new RegExp(
    `${key}\\s*:\\s*(?:"((?:\\\\.|[^"\\\\])*)"|'((?:\\\\.|[^'\\\\])*)'|\`((?:\\\\.|[^\`\\\\])*)\`)`,
  );
  const m = block.match(re);
  if (!m) return "";
  return (m[1] ?? m[2] ?? m[3] ?? "").replace(/\\n/g, "\n");
}

function closeQuote(text, start) {
  const q = text[start];
  let escape = false;
  for (let i = start + 1; i < text.length; i += 1) {
    const c = text[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (c === "\\") {
      escape = true;
      continue;
    }
    if (c === q) return i;
  }
  return -1;
}

function extractValueAfterKey(block, key) {
  const re = new RegExp(`${key}\\s*:`);
  const m = re.exec(block);
  if (!m) return "";
  let i = m.index + m[0].length;
  while (i < block.length && /\s/.test(block[i])) i += 1;
  const c = block[i];
  if (c === '"' || c === "'" || c === "`") {
    const end = closeQuote(block, i);
    return end < 0 ? "" : block.slice(i + 1, end);
  }
  if (c === "[") {
    const end = matchPair(block, i, "[", "]");
    return end < 0 ? "" : block.slice(i, end + 1);
  }
  if (c === "{") {
    const end = matchPair(block, i, "{", "}");
    return end < 0 ? "" : block.slice(i, end + 1);
  }
  return "";
}

function tsBodyLength(block) {
  const parts = [
    extractQuotedField(block, "bottomLine"),
    extractValueAfterKey(block, "keyPoints"),
    extractValueAfterKey(block, "sections"),
    extractValueAfterKey(block, "whatToDo"),
    extractValueAfterKey(block, "body"),
    extractValueAfterKey(block, "content"),
  ];
  return parts.join("\n").trim().length;
}

/**
 * Keep only this object's own keys so a parent `{ ...free, ...pro }`
 * cannot inherit a nested `tier: "pro"` or the first nested `slug`.
 */
function sliceTopLevel(block) {
  if (!block || block[0] !== "{") return block;
  let depth = 0;
  let inStr = false;
  let quote = "";
  let escape = false;
  let out = "";
  for (let i = 0; i < block.length; i += 1) {
    const c = block[i];
    if (inStr) {
      if (depth === 1) out += c;
      if (escape) {
        escape = false;
        continue;
      }
      if (c === "\\") {
        escape = true;
        continue;
      }
      if (c === quote) inStr = false;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      inStr = true;
      quote = c;
      if (depth === 1) out += c;
      continue;
    }
    if (c === "{") {
      depth += 1;
      if (depth === 1) out += c;
      continue;
    }
    if (c === "}") {
      if (depth === 1) out += c;
      depth -= 1;
      continue;
    }
    if (depth === 1) out += c;
  }
  return out;
}

function recordIsPro(top) {
  return (
    /\btier\s*:\s*["']pro["']/.test(top) ||
    /\bisPro\s*:\s*true/.test(top) ||
    /\baudience\s*:\s*["']pro["']/.test(top)
  );
}

function recordFromBlock(block) {
  const top = sliceTopLevel(block);
  const slug = extractQuotedField(top, "slug");
  if (!slug) return null;
  const teaser = extractQuotedField(top, "teaser");
  return {
    slug,
    isPro: recordIsPro(top),
    teaserLen: teaser.trim().length,
    bodyLen: tsBodyLength(block),
    sourceMdPath: extractQuotedField(top, "sourceMdPath"),
    attestationPath: extractQuotedField(top, "attestationPath"),
  };
}

/**
 * Pre-fix parser: first `{` that contains a slug and any nested
 * `tier: "pro"` is treated as one Pro article. Exported so tests
 * prove Riley's free+Pro registry hole on this algorithm.
 */
export function extractTsProArticlesLegacy(text) {
  const results = [];
  const seen = new Set();
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] !== "{") continue;
    const end = matchPair(text, i, "{", "}");
    if (end < 0) continue;
    const block = text.slice(i, end + 1);
    const slug = extractQuotedField(block, "slug");
    const isPro =
      /\btier\s*:\s*["']pro["']/.test(block) ||
      /\bisPro\s*:\s*true/.test(block) ||
      /\baudience\s*:\s*["']pro["']/.test(block);
    if (!slug || !isPro) continue;
    if (seen.has(slug)) continue;
    seen.add(slug);
    const teaser = extractQuotedField(block, "teaser");
    results.push({
      slug,
      isPro: true,
      teaserLen: teaser.trim().length,
      bodyLen: tsBodyLength(block),
      sourceMdPath: extractQuotedField(block, "sourceMdPath"),
      attestationPath: extractQuotedField(block, "attestationPath"),
    });
    i = end;
  }
  return results;
}

/** Every TS object with a top-level slug — Pro and free, classified per record. */
export function extractTsRecords(text) {
  const results = [];
  const seen = new Set();
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] !== "{") continue;
    const end = matchPair(text, i, "{", "}");
    if (end < 0) continue;
    const row = recordFromBlock(text.slice(i, end + 1));
    if (!row) continue;
    if (seen.has(row.slug)) {
      i = end;
      continue;
    }
    seen.add(row.slug);
    results.push(row);
    i = end;
  }
  return results;
}

export function extractTsProArticles(text) {
  return extractTsRecords(text).filter((row) => row.isPro);
}

function measureMarkdown(filePath, text, forceSlug) {
  const slugFromFile = slugFromPath(filePath);
  const { matter, body } = extractFrontMatter(text);
  const block = matter || text;
  const fmSlug = yamlValue(block, "slug");
  const slug = forceSlug || fmSlug || slugFromFile;
  const teaser = yamlValue(block, "teaser");
  let bodyLen = body.trim().length;
  if (bodyLen === 0 && !matter) {
    const lines = text.split(/\r?\n/);
    const teaserLine = lines.find((l) => /^\s*teaser:/i.test(l));
    bodyLen = text.trim().length;
    if (teaserLine) {
      bodyLen = Math.max(0, text.trim().length - teaser.trim().length);
    }
  }
  return { slug, teaserLen: teaser.trim().length, bodyLen };
}

function collectFromFile(filePath, text, opts = {}) {
  const forceSlug = opts.forceSlug || "";
  const forcePro = Boolean(opts.forcePro);
  const ext = extOf(filePath);
  const slugFromFile = forceSlug || slugFromPath(filePath);

  if (ext === ".ts" || ext === ".tsx" || ext === ".js" || ext === ".mjs") {
    return extractTsProArticles(text);
  }

  if (ext === ".json") {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return [];
    }
    const items = Array.isArray(parsed) ? parsed : [parsed];
    const rows = [];
    for (const item of items) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      if (
        !forcePro &&
        !isProObject(item) &&
        !isMarkedPro(JSON.stringify(item))
      ) {
        continue;
      }
      rows.push(measureJsonObject(item, slugFromFile));
    }
    return rows;
  }

  if (forcePro || isMarkedPro(text)) {
    return [measureMarkdown(filePath, text, forceSlug)];
  }
  return [];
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

function relTo(root, abs) {
  return relative(root, abs).replace(/\\/g, "/");
}

function pushRow(acc, root, absPath, measured, failExisting) {
  const longer = measured.bodyLen > measured.teaserLen;
  const rel = relTo(root, absPath);
  const row = {
    file: rel,
    slug: measured.slug,
    bodyLen: measured.bodyLen,
    teaserLen: measured.teaserLen,
    longer,
    listed: CURRENT_SET.has(measured.slug),
  };
  acc.scanned.push(row);
  if (!longer) return;
  const msg = `${rel} (slug=${measured.slug}) Pro body length ${measured.bodyLen} > teaser ${measured.teaserLen}`;
  if (row.listed && !failExisting) {
    acc.warnings.push(msg);
  } else {
    acc.failures.push(msg);
  }
}

function readText(abs) {
  try {
    return readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}

function resolveLinked(repoRoot, rel) {
  if (!rel || typeof rel !== "string") return null;
  const trimmed = rel.trim();
  if (!trimmed) return null;
  if (trimmed.includes("://")) return null;
  if (trimmed.startsWith("internal:")) return null;
  const resolved = resolve(repoRoot, trimmed);
  const root = resolve(repoRoot);
  if (resolved !== root && !resolved.startsWith(`${root}/`)) return null;
  let st;
  try {
    st = statSync(resolved);
  } catch {
    return null;
  }
  if (!st.isFile()) return null;
  return resolved;
}

function scanFiles(root, files, acc, opts) {
  const failExisting = Boolean(opts.failExisting);
  for (const full of files) {
    const text = readText(full);
    if (text == null) continue;
    const measured = collectFromFile(full, text, opts);
    for (const row of measured) {
      pushRow(acc, root, full, row, failExisting);
    }
  }
}

/**
 * @param {string} contentRoot absolute path to a content/ (or fixture) tree
 * @param {{ failExisting?: boolean }} [opts]
 */
export function scanContentProBodies(contentRoot, opts = {}) {
  const acc = {
    ok: true,
    failExisting: Boolean(opts.failExisting),
    currentSlugs: [...CURRENT_PRO_INSIGHT_SLUGS],
    scanned: [],
    warnings: [],
    failures: [],
  };
  scanFiles(contentRoot, walkFiles(contentRoot), acc, opts);
  acc.ok = acc.failures.length === 0;
  return acc;
}

/**
 * @param {string} repoRoot absolute path to a repo (or mini-repo fixture)
 * @param {{ failExisting?: boolean }} [opts]
 */
export function scanRepoProBodies(repoRoot, opts = {}) {
  const root = resolve(repoRoot);
  const acc = {
    ok: true,
    failExisting: Boolean(opts.failExisting),
    currentSlugs: [...CURRENT_PRO_INSIGHT_SLUGS],
    scanned: [],
    warnings: [],
    failures: [],
  };
  const failExisting = Boolean(opts.failExisting);

  const contentDir = join(root, "content");
  let contentExists = false;
  try {
    contentExists = statSync(contentDir).isDirectory();
  } catch {
    contentExists = false;
  }
  if (contentExists) {
    scanFiles(root, walkFiles(contentDir), acc, opts);
  } else {
    scanFiles(root, walkFiles(root), acc, opts);
  }

  for (const rel of CATALOG_REL_PATHS) {
    const abs = join(root, rel);
    const text = readText(abs);
    if (text == null) continue;
    for (const row of collectFromFile(abs, text)) {
      pushRow(acc, root, abs, row, failExisting);
    }
  }

  const registryAbs = join(root, REGISTRY_REL_PATH);
  const registryText = readText(registryAbs);
  const linked = [];
  if (registryText != null) {
    const records = extractTsRecords(registryText);
    for (const row of records) {
      if (!row.isPro) continue;
      pushRow(acc, root, registryAbs, row, failExisting);
      for (const rel of [row.sourceMdPath, row.attestationPath]) {
        const linkedAbs = resolveLinked(root, rel);
        if (linkedAbs) linked.push({ abs: linkedAbs, slug: row.slug });
      }
    }
  }

  const seenLinked = new Set();
  for (const item of linked) {
    if (seenLinked.has(item.abs)) continue;
    seenLinked.add(item.abs);
    const text = readText(item.abs);
    if (text == null) continue;
    const measured = collectFromFile(item.abs, text, {
      forceSlug: item.slug,
      forcePro: true,
    });
    if (measured.length === 0) {
      pushRow(
        acc,
        root,
        item.abs,
        measureMarkdown(item.abs, text, item.slug),
        failExisting,
      );
      continue;
    }
    for (const row of measured) {
      pushRow(
        acc,
        root,
        item.abs,
        { ...row, slug: row.slug || item.slug },
        failExisting,
      );
    }
  }

  acc.ok = acc.failures.length === 0;
  return acc;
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
  const root = resolve(args.root ?? repoRootFromHere());
  const result = scanRepoProBodies(root, {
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
