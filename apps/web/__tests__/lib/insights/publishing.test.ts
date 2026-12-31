import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DESK_NOTES } from "@/lib/insights/content/desk-notes";
import { DOCTRINE } from "@/lib/insights/content/doctrine";
import { getFeaturedDeskNote } from "@/lib/insights/content";
import type { InsightArticle } from "@/lib/insights/types";
import {
  ARCHIVED_BANNER,
  ARCHIVED_DOCTRINE_SLUGS,
  CURRENT_DOCTRINE_SLUGS,
  evaluateInsightForReaders,
  hashRenderedCatalog,
  hashUtf8Bytes,
  insightDocumentContainsBody,
  insightsThisWeekEmptyCopy,
  isAllowedInsightSourcePath,
  LEGACY_GRANDFATHER_STATUS,
  LEGACY_GRANDFATHERED_SLUGS,
  listPublicSitemapInsightEntries,
  listReadableInsights,
  listSearchableInsightDocuments,
  prefixArchivedMetadata,
  publicInsightDocument,
  RILEY_NASH_EDITOR,
  toInsightListItem,
  INSIGHT_PUBLISH_REGISTRY,
  type InsightAudience,
  type InsightClearanceAttestation,
  type InsightPublishContext,
  type InsightPublishRecord,
} from "@/lib/insights/publishing";
import { insightRouteMetadata } from "@/lib/insights/publishing/metadata";
import { buildPublicSitemap } from "@/lib/seo";

const MIGRATION_NOW = new Date("2026-12-31T18:00:00-05:00");
const PRO_BODY_SNIPPET =
  "Steam without a fair update is how you buy the wrong side of the news.";

const FIXTURE_DIR = path.join(__dirname, "fixtures");
const SOURCE_MD_PATH = "__tests__/lib/insights/fixtures/synthetic-desk-note.md";
const ATTESTATION_PATH =
  "__tests__/lib/insights/fixtures/clearances/synthetic.json";
const INTERNAL_GATE_NOTE_PATH = "internal:riley-gate-notes/synthetic-desk-note";
const INTERNAL_GATE_NOTE_BYTES = Buffer.from(
  "internal-gate-note-bytes-not-in-repo",
);
const ZERO_HASH =
  "0000000000000000000000000000000000000000000000000000000000000000";

function fixtureBytes(rel: string): Buffer | null {
  const name = rel.split("/").pop();
  if (!name) return null;
  try {
    return readFileSync(path.join(FIXTURE_DIR, name));
  } catch {
    return null;
  }
}

function sampleArticle(
  overrides: Partial<InsightArticle> & Pick<InsightArticle, "slug">,
): InsightArticle {
  return {
    kind: "desk-note",
    title: "Synthetic note",
    updatedAt: "2026-12-01",
    tier: "free",
    bottomLine: "Synthetic bottom line for tests.",
    keyPoints: ["Synthetic key point."],
    sections: [
      {
        heading: "Synthetic section",
        blocks: ["Synthetic body sentence unique to this fixture."],
      },
    ],
    whatToDo: [{ text: "Read Doctrine." }],
    teaser: "Synthetic teaser.",
    ...overrides,
  };
}

function clearedRecord(
  article: InsightArticle,
  overrides: Partial<InsightPublishRecord> = {},
): InsightPublishRecord {
  return {
    slug: article.slug,
    kind: article.kind,
    state: "published",
    tier: article.tier,
    publishAt: "2026-12-01T12:00:00-05:00",
    sourceMdPath: SOURCE_MD_PATH,
    attestationPath: ATTESTATION_PATH,
    ...overrides,
  };
}

function attestationFor(
  article: InsightArticle,
  record: InsightPublishRecord,
  extra: Partial<InsightClearanceAttestation> = {},
): InsightClearanceAttestation {
  const sourceBytes = fixtureBytes(SOURCE_MD_PATH);
  if (!sourceBytes) throw new Error("missing CLEAR test fixtures");
  return {
    slug: article.slug,
    verdict: "CLEAR",
    editor: RILEY_NASH_EDITOR,
    sourceMdSha256: hashUtf8Bytes(sourceBytes),
    catalogSha256: hashRenderedCatalog(article, record),
    gateNoteSha256: hashUtf8Bytes(INTERNAL_GATE_NOTE_BYTES),
    gateNotePath: INTERNAL_GATE_NOTE_PATH,
    clearedAt: "2026-12-01T12:00:00-05:00",
    fixture: true,
    ...extra,
  };
}

function ctxForClear(
  article: InsightArticle,
  record: InsightPublishRecord,
  opts: {
    now?: Date;
    honorFixtureClearances?: boolean;
    attestation?: Partial<InsightClearanceAttestation>;
    catalogArticle?: InsightArticle;
    readSourceBytes?: InsightPublishContext["readSourceBytes"];
  } = {},
): InsightPublishContext {
  const path = record.attestationPath ?? ATTESTATION_PATH;
  const json = JSON.stringify(
    attestationFor(opts.catalogArticle ?? article, record, opts.attestation),
  );
  return {
    articles: [article],
    records: { [article.slug]: record },
    now: opts.now ?? MIGRATION_NOW,
    honorFixtureClearances: opts.honorFixtureClearances,
    readSourceBytes:
      opts.readSourceBytes ??
      ((rel) => {
        if (rel === path) return Buffer.from(json);
        return fixtureBytes(rel);
      }),
  };
}

function liveCtx(): InsightPublishContext {
  return {
    articles: [...DOCTRINE, ...DESK_NOTES],
    records: INSIGHT_PUBLISH_REGISTRY,
    now: MIGRATION_NOW,
  };
}

describe("insights publishing workflow", () => {
  it("fails closed when clearance is missing", () => {
    const article = sampleArticle({ slug: "missing-clearance" });
    const record = clearedRecord(article, {
      attestationPath: null,
      sourceMdPath: null,
    });
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, record),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("missing_clearance");
  });

  it("fails closed when source .md bytes change after CLEAR", () => {
    const article = sampleArticle({ slug: "edited-after-clear" });
    const record = clearedRecord(article);
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, record, {
        readSourceBytes: (rel) => {
          if (rel === SOURCE_MD_PATH) {
            return Buffer.from("mutated source after CLEAR\n");
          }
          if (rel === ATTESTATION_PATH) {
            return Buffer.from(JSON.stringify(attestationFor(article, record)));
          }
          return fixtureBytes(rel);
        },
      }),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("clearance_hash_mismatch");
  });

  it("rejects CLEAR from any editor other than Riley Nash", () => {
    const article = sampleArticle({ slug: "wrong-editor" });
    const record = clearedRecord(article);
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, record, { attestation: { editor: "Casey Voss" } }),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("invalid_clearance");
  });

  it("rejects a RETURN verdict", () => {
    const article = sampleArticle({ slug: "returned-note" });
    const record = clearedRecord(article);
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, record, { attestation: { verdict: "RETURN" } }),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("invalid_clearance");
  });

  it("rejects fixture clearances outside tests", () => {
    const article = sampleArticle({ slug: "fixture-in-prod" });
    const record = clearedRecord(article);
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, record, { honorFixtureClearances: false }),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("invalid_clearance");
  });

  it("rejects fixture clearances in production even if INSIGHTS_ALLOW_FIXTURE_CLEARANCES is set", () => {
    const article = sampleArticle({ slug: "fixture-env-var" });
    const record = clearedRecord(article);
    const prevNode = process.env.NODE_ENV;
    const prevFlag = process.env.INSIGHTS_ALLOW_FIXTURE_CLEARANCES;
    process.env.NODE_ENV = "production";
    process.env.INSIGHTS_ALLOW_FIXTURE_CLEARANCES = "1";
    try {
      const view = evaluateInsightForReaders(
        article.slug,
        "anonymous",
        ctxForClear(article, record),
      );
      expect(view.ok).toBe(false);
      if (!view.ok) expect(view.reason).toBe("invalid_clearance");
    } finally {
      process.env.NODE_ENV = prevNode;
      if (prevFlag === undefined) {
        delete process.env.INSIGHTS_ALLOW_FIXTURE_CLEARANCES;
      } else {
        process.env.INSIGHTS_ALLOW_FIXTURE_CLEARANCES = prevFlag;
      }
    }
  });

  it("rejects CLEAR when the rendered catalog hash no longer matches", () => {
    const article = sampleArticle({ slug: "catalog-mismatch" });
    const record = clearedRecord(article);
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, record, {
        attestation: { catalogSha256: ZERO_HASH },
      }),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("clearance_hash_mismatch");
  });

  it("hides a Pro article flipped to free under an existing CLEAR", () => {
    const pro = sampleArticle({
      slug: "pro-to-free",
      tier: "pro",
      keyPoints: ["Pro-only key point unique."],
      sections: [{ heading: "Pro body", blocks: ["Pro-only section unique."] }],
    });
    const proRecord = clearedRecord(pro);
    const free = { ...pro, tier: "free" as const };
    const freeRecord = { ...proRecord, tier: "free" as const };
    const view = evaluateInsightForReaders(
      free.slug,
      "anonymous",
      ctxForClear(free, freeRecord, { catalogArticle: pro }),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("clearance_hash_mismatch");
  });

  it("rejects CLEAR missing a filed source or attestation path", () => {
    const article = sampleArticle({ slug: "missing-sources" });
    const record = clearedRecord(article, {
      sourceMdPath: "",
      attestationPath: "",
    });
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, record),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("missing_clearance");
  });

  it("rejects LEGACY_GRANDFATHERED on a slug outside the existing catalog", () => {
    const article = sampleArticle({ slug: "brand-new-note" });
    const record: InsightPublishRecord = {
      slug: article.slug,
      kind: article.kind,
      state: "published",
      tier: article.tier,
      publishAt: "2026-12-01T12:00:00-05:00",
      legacy: {
        status: LEGACY_GRANDFATHER_STATUS,
        recordedAt: "2026-12-31T12:00:00-05:00",
        contentHash: hashRenderedCatalog(article),
      },
    };
    const view = evaluateInsightForReaders(article.slug, "anonymous", {
      articles: [article],
      records: { [article.slug]: record },
      now: MIGRATION_NOW,
    });
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("invalid_clearance");
  });

  it("hides an edited LEGACY_GRANDFATHERED article", () => {
    const original = DOCTRINE.find((a) => a.slug === "threshold-discipline");
    expect(original).toBeTruthy();
    const edited = { ...original!, title: `${original!.title} (edited)` };
    const view = evaluateInsightForReaders(edited.slug, "anonymous", {
      articles: [edited],
      records: INSIGHT_PUBLISH_REGISTRY,
      now: MIGRATION_NOW,
    });
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("clearance_hash_mismatch");
  });

  it("shows process-over-outcomes with Riley's CLEAR attestation", () => {
    const record = INSIGHT_PUBLISH_REGISTRY["process-over-outcomes"];
    const article = DOCTRINE.find((a) => a.slug === "process-over-outcomes");
    expect(article).toBeTruthy();
    expect(record.legacy).toBeUndefined();
    expect(record.sourceMdPath).toBe(
      "content/writers/insights/process-over-outcomes.md",
    );
    expect(record.attestationPath).toBe(
      "content/insights/clearances/process-over-outcomes.json",
    );
    const sourceMd = readFileSync(
      path.join(
        __dirname,
        "../../../../../content/writers/insights/process-over-outcomes.md",
      ),
      "utf8",
    );
    expect(sourceMd).toContain(article!.title);
    expect(sourceMd).toContain(article!.bottomLine);
    for (const point of article!.keyPoints) {
      expect(sourceMd).toContain(point);
    }
    for (const section of article!.sections) {
      expect(sourceMd).toContain(section.heading);
      for (const block of section.blocks) {
        expect(sourceMd).toContain(block);
      }
    }
    for (const item of article!.whatToDo) {
      expect(sourceMd).toContain(item.text);
    }
    const view = evaluateInsightForReaders(
      "process-over-outcomes",
      "anonymous",
      liveCtx(),
    );
    expect(view.ok).toBe(true);
    if (view.ok) {
      expect(view.visibility).toBe("current");
      expect(view.bodyRedacted).toBe(false);
      expect(view.article.title).toBe("Process Over Outcomes");
    }
    expect(hashRenderedCatalog(article!, record)).toBe(
      "b30a98958dfb8395e52976d7df18028a9fd732c57748bf6faab2175320241b4b",
    );
  });

  it("hides scheduled notes before publishAt and shows them after", () => {
    const article = sampleArticle({ slug: "scheduled-note" });
    const record = clearedRecord(article, {
      state: "scheduled",
      publishAt: "2027-01-15T12:00:00-05:00",
    });

    const before = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, record, {
        now: new Date("2027-01-15T11:59:00-05:00"),
      }),
    );
    expect(before.ok).toBe(false);
    if (!before.ok) expect(before.reason).toBe("scheduled");

    const after = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, record, {
        now: new Date("2027-01-15T12:00:01-05:00"),
      }),
    );
    expect(after.ok).toBe(true);
    if (after.ok) expect(after.visibility).toBe("current");
  });

  it("gates Pro bodies for anonymous and free; Pro audience sees the body", () => {
    const article = sampleArticle({
      slug: "pro-gated-note",
      tier: "pro",
      keyPoints: ["Pro-only key point unique."],
      sections: [{ heading: "Pro body", blocks: ["Pro-only section unique."] }],
    });
    const record = clearedRecord(article);
    const context = ctxForClear(article, record);

    const check = (audience: InsightAudience) =>
      evaluateInsightForReaders(article.slug, audience, context);

    for (const audience of ["anonymous", "free"] as const) {
      const view = check(audience);
      expect(view.ok).toBe(true);
      if (!view.ok) continue;
      expect(view.bodyRedacted).toBe(true);
      expect(view.article.keyPoints).toEqual([]);
      expect(view.article.sections).toEqual([]);
      expect(view.article.whatToDo).toEqual([]);
      const doc = publicInsightDocument(article, audience);
      expect(insightDocumentContainsBody(doc)).toBe(false);
      expect(JSON.stringify(doc)).not.toContain("Pro-only section unique.");
    }

    const pro = check("pro");
    expect(pro.ok).toBe(true);
    if (pro.ok) {
      // Default source is `none` — Pro bodies are not served.
      expect(pro.bodyWithheld).toBe(true);
      expect(pro.article.keyPoints).toEqual([]);
      expect(JSON.stringify(pro.article)).not.toContain(
        "Pro-only section unique.",
      );
    }

    const localDev = evaluateInsightForReaders(article.slug, "pro", {
      ...context,
      proBodySource: "local-dev",
    });
    expect(localDev.ok).toBe(true);
    if (localDev.ok) {
      expect(localDev.bodyWithheld).toBe(false);
      expect(localDev.bodyRedacted).toBe(false);
      expect(localDev.article.keyPoints).toContain(
        "Pro-only key point unique.",
      );
      expect(JSON.stringify(localDev.article.sections)).toContain(
        "Pro-only section unique.",
      );
    }
  });

  it("marks expired notes archived with needsReview only when a review date passed", () => {
    const article = sampleArticle({ slug: "expired-note" });
    const record = clearedRecord(article, {
      expiresAt: "2026-12-15T23:59:59.999-05:00",
      reviewBy: "2026-12-15T23:59:59.999-05:00",
    });
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, record),
    );
    expect(view.ok).toBe(true);
    if (view.ok) {
      expect(view.visibility).toBe("archived");
      expect(view.needsReview).toBe(true);
    }

    const manual = sampleArticle({ slug: "manual-archive" });
    const manualRecord = clearedRecord(manual, { state: "expired" });
    const manualView = evaluateInsightForReaders(
      manual.slug,
      "anonymous",
      ctxForClear(manual, manualRecord),
    );
    expect(manualView.ok).toBe(true);
    if (manualView.ok) {
      expect(manualView.visibility).toBe("archived");
      expect(manualView.needsReview).toBe(false);
    }
  });

  it("fails closed on unknown or missing states", () => {
    const article = sampleArticle({ slug: "bad-state" });
    const base = clearedRecord(article);

    const unknown = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, {
        ...base,
        state: "live",
      } as InsightPublishRecord),
    );
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.reason).toBe("unknown_state");

    const missing = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, {
        ...base,
        state: undefined,
      } as unknown as InsightPublishRecord),
    );
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.reason).toBe("missing_state");

    const draft = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, { ...base, state: "draft" }),
    );
    expect(draft.ok).toBe(false);
    if (!draft.ok) expect(draft.reason).toBe("draft");

    const clearedOnly = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, { ...base, state: "fact_gate_cleared" }),
    );
    expect(clearedOnly.ok).toBe(false);
    if (!clearedOnly.ok) expect(clearedOnly.reason).toBe("fact_gate_cleared");

    const withdrawn = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, { ...base, state: "withdrawn" }),
    );
    expect(withdrawn.ok).toBe(false);
    if (!withdrawn.ok) expect(withdrawn.reason).toBe("withdrawn");

    const noRecord = evaluateInsightForReaders(article.slug, "anonymous", {
      articles: [article],
      records: {},
      now: MIGRATION_NOW,
    });
    expect(noRecord.ok).toBe(false);
    if (!noRecord.ok) expect(noRecord.reason).toBe("missing_record");
  });

  it("migrates existing articles as LEGACY_GRANDFATHERED, never CLEAR", () => {
    const catalog = [...DOCTRINE, ...DESK_NOTES];
    const catalogSlugs = new Set(catalog.map((a) => a.slug));
    const registrySlugs = Object.keys(INSIGHT_PUBLISH_REGISTRY);

    expect(registrySlugs.sort()).toEqual([...catalogSlugs].sort());
    expect([...LEGACY_GRANDFATHERED_SLUGS].sort()).toEqual(
      [...catalogSlugs].filter((s) => s !== "process-over-outcomes").sort(),
    );
    expect(DOCTRINE).toHaveLength(10);
    expect(DESK_NOTES).toHaveLength(5);
    expect(CURRENT_DOCTRINE_SLUGS).toHaveLength(4);
    expect(ARCHIVED_DOCTRINE_SLUGS).toHaveLength(6);

    const context = liveCtx();

    for (const article of catalog) {
      const record = INSIGHT_PUBLISH_REGISTRY[article.slug];
      expect(record).toBeTruthy();

      const anonymous = evaluateInsightForReaders(
        article.slug,
        "anonymous",
        context,
      );

      if (article.slug === "process-over-outcomes") {
        expect(record.legacy).toBeUndefined();
        expect(record.migration).toBeUndefined();
        expect(record.sourceMdPath).toBe(
          "content/writers/insights/process-over-outcomes.md",
        );
        expect(record.attestationPath).toBe(
          "content/insights/clearances/process-over-outcomes.json",
        );
        expect(anonymous.ok).toBe(true);
        if (anonymous.ok) {
          expect(anonymous.visibility).toBe("current");
          expect(anonymous.bodyRedacted).toBe(false);
        }
        continue;
      }

      expect(record.attestationPath).toBeUndefined();

      expect(record.migration).toBe("legacy-published-20261231");
      expect(record.legacy?.status).toBe(LEGACY_GRANDFATHER_STATUS);
      expect(record.legacy?.contentHash).toMatch(/^[a-f0-9]{64}$/);

      expect(anonymous.ok).toBe(true);
      if (!anonymous.ok) continue;

      if (article.kind === "doctrine") {
        const keepCurrent = (
          CURRENT_DOCTRINE_SLUGS as readonly string[]
        ).includes(article.slug);
        expect(anonymous.visibility).toBe(keepCurrent ? "current" : "archived");
        expect(anonymous.needsReview).toBe(false);
        expect(anonymous.bodyRedacted).toBe(false);
      } else {
        expect(anonymous.visibility).toBe("archived");
        expect(anonymous.needsReview).toBe(true);
        if (article.tier === "pro") {
          expect(anonymous.bodyRedacted).toBe(true);
          expect(JSON.stringify(anonymous.article)).not.toContain(
            PRO_BODY_SNIPPET,
          );
        } else {
          expect(anonymous.bodyRedacted).toBe(false);
        }
      }
    }
  });

  it("keeps Pro bodies out of public search, sitemap, and metadata-shaped docs", () => {
    const sitemap = listPublicSitemapInsightEntries(MIGRATION_NOW);
    const sitemapJson = JSON.stringify(sitemap);
    expect(sitemapJson).not.toContain(PRO_BODY_SNIPPET);
    expect(sitemap.some((e) => e.path.includes("/insights/notes/"))).toBe(
      false,
    );
    expect(
      sitemap.some((e) => e.path === "/insights/doctrine/threshold-discipline"),
    ).toBe(true);
    expect(
      sitemap.some(
        (e) => e.path === "/insights/doctrine/process-over-outcomes",
      ),
    ).toBe(true);
    expect(
      sitemap.some(
        (e) => e.path === "/insights/doctrine/make-our-number-first",
      ),
    ).toBe(false);
    expect(sitemap.every((e) => e.tier === "free")).toBe(true);

    for (const audience of ["anonymous", "free"] as const) {
      const docs = listSearchableInsightDocuments(audience, liveCtx());
      const blob = JSON.stringify(docs);
      expect(blob).not.toContain(PRO_BODY_SNIPPET);
      expect(docs.some((d) => d.slug === "mlb-injury-reprice-logic")).toBe(
        false,
      );
      expect(docs.some((d) => d.kind === "desk-note")).toBe(false);
      expect(docs.some((d) => d.slug === "make-our-number-first")).toBe(false);
      expect(docs.some((d) => d.slug === "process-over-outcomes")).toBe(true);
    }

    const publicSitemap = buildPublicSitemap();
    const paths = publicSitemap.map((e) => e.path);
    expect(paths).toContain("/insights/doctrine/threshold-discipline");
    expect(paths).toContain("/insights/doctrine/process-over-outcomes");
    expect(paths).not.toContain("/insights/doctrine/make-our-number-first");
    expect(paths).not.toContain("/insights/notes/cfb-survivor-trap-spots");
    expect(paths).not.toContain("/insights/notes/mlb-injury-reprice-logic");
    expect(JSON.stringify(publicSitemap)).not.toContain(PRO_BODY_SNIPPET);
  });

  it("does not treat expired August desk notes as This Week", () => {
    const { current, archived } = listReadableInsights(
      "anonymous",
      "desk-note",
      liveCtx(),
    );
    expect(current).toHaveLength(0);
    expect(archived.length).toBe(DESK_NOTES.length);
    expect(getFeaturedDeskNote()).toBeNull();
  });

  it("listing cards omit bodies from the payload", () => {
    const pro = DESK_NOTES.find((n) => n.slug === "mlb-injury-reprice-logic");
    expect(pro).toBeTruthy();
    const item = toInsightListItem(pro!);
    expect(item.sections).toEqual([]);
    expect(item.keyPoints).toEqual([]);
    expect(item.whatToDo).toEqual([]);
    expect(item.bottomLine).toBe("");
    expect(JSON.stringify(item)).not.toContain(PRO_BODY_SNIPPET);
    expect(JSON.stringify(item)).not.toContain(pro!.bottomLine);
  });

  it("noindexes Pro and archived notes and prefixes archived metadata", () => {
    const pro = evaluateInsightForReaders(
      "mlb-injury-reprice-logic",
      "anonymous",
      liveCtx(),
    );
    const proMeta = insightRouteMetadata(pro);
    expect(proMeta.robots).toEqual({
      index: false,
      follow: false,
      nocache: true,
    });
    expect(JSON.stringify(proMeta)).not.toContain(PRO_BODY_SNIPPET);
    expect(String(proMeta.title)).toMatch(/^Archived — /);
    expect(String(proMeta.description)).toMatch(/^Archived — /);
    expect(String(proMeta.openGraph?.title)).toMatch(/^Archived — /);
    expect(String(proMeta.openGraph?.description)).toMatch(/^Archived — /);
    expect(String(proMeta.twitter?.title)).toMatch(/^Archived — /);
    expect(String(proMeta.twitter?.description)).toMatch(/^Archived — /);

    const doctrine = evaluateInsightForReaders(
      "threshold-discipline",
      "anonymous",
      liveCtx(),
    );
    const doctrineMeta = insightRouteMetadata(doctrine);
    expect(doctrineMeta.robots).toEqual({ index: true, follow: true });
    expect(String(doctrineMeta.title)).not.toMatch(/^Archived — /);
  });

  it("does not publish launch-2027 packets", () => {
    expect(
      INSIGHT_PUBLISH_REGISTRY["how-kei-works-casey-voss"],
    ).toBeUndefined();
    expect(
      [...DOCTRINE, ...DESK_NOTES].some((a) =>
        a.slug.includes("how-kei-works"),
      ),
    ).toBe(false);
  });

  it("keeps This Week empty copy conditional and truthful", () => {
    expect(
      insightsThisWeekEmptyCopy({
        openFreeCount: 1,
        currentProCount: 0,
        archivedCount: 5,
      }),
    ).toBeNull();
    expect(
      insightsThisWeekEmptyCopy({
        openFreeCount: 0,
        currentProCount: 2,
        archivedCount: 0,
      }),
    ).toBe(
      "No open (free) desk notes on the shelf. Current Pro notes are listed below. Doctrine still applies.",
    );
    expect(
      insightsThisWeekEmptyCopy({
        openFreeCount: 0,
        currentProCount: 0,
        archivedCount: 0,
      }),
    ).toBe("No current desk notes on the shelf. Doctrine still applies.");
    expect(
      insightsThisWeekEmptyCopy({
        openFreeCount: 0,
        currentProCount: 0,
        archivedCount: 3,
      }),
    ).toContain("Archived notes are listed below");
    expect(ARCHIVED_BANNER).toBe(
      "Archived — this note is not current desk copy.",
    );
    expect(prefixArchivedMetadata("Price Matters — Doctrine")).toBe(
      "Archived — Price Matters — Doctrine",
    );
  });

  it("traces Insights source markdown and clearance attestations in the Next bundle", () => {
    const cfg = readFileSync(
      path.join(__dirname, "../../../next.config.ts"),
      "utf8",
    );
    expect(cfg).toContain("../../content/insights/clearances/**/*");
    expect(cfg).toContain("../../content/writers/**/*");
    for (const route of [
      '"/insights"',
      '"/insights/doctrine"',
      '"/insights/doctrine/[slug]"',
      '"/insights/notes/[slug]"',
      '"/insights/sports"',
      '"/insights/sports/[sport]"',
      '"/insights/[slug]"',
    ]) {
      expect(cfg).toContain(route);
    }
    expect(cfg).not.toContain('"/pro/clv-tracker"');
    expect(cfg).not.toContain("nfl-clv-benchmark-report.json");
    expect(
      isAllowedInsightSourcePath("content/insights/clearances/x.json"),
    ).toBe(true);
    expect(isAllowedInsightSourcePath("content/writers/example.md")).toBe(true);
    expect(isAllowedInsightSourcePath("data/ops/secret.json")).toBe(false);
  });

  it("does not import CLV data into the tracker page", () => {
    const page = readFileSync(
      path.join(__dirname, "../../../app/(pro)/pro/clv-tracker/page.tsx"),
      "utf8",
    );
    expect(page).toContain("CLV Tracker is not currently available.");
    expect(page).toContain("NflProShell");
    expect(page).not.toContain("loadNflClvBenchmarkReport");
    expect(page).not.toContain("restricted internal data");
  });

  it("does not import the CLV benchmark loader on the tracking page", () => {
    const page = readFileSync(
      path.join(__dirname, "../../../app/(pro)/pro/[sport]/tracking/page.tsx"),
      "utf8",
    );
    expect(page).not.toContain("loadNflClvBenchmarkReport");
    expect(page).toContain("CLV tracking is not currently available.");
  });
});
