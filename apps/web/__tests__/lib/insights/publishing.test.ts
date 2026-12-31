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
  hashClearBinding,
  hashUtf8Bytes,
  insightDocumentContainsBody,
  insightsThisWeekEmptyCopy,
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
  type InsightFactGateClearance,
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
const GATE_NOTE_PATH = "__tests__/lib/insights/fixtures/riley-gate-note.md";

function fixtureBytes(rel: string): Buffer | null {
  const name = rel.split("/").pop();
  if (!name) return null;
  try {
    return readFileSync(path.join(FIXTURE_DIR, name));
  } catch {
    return null;
  }
}

function rileyClearance(): InsightFactGateClearance {
  const sourceBytes = fixtureBytes(SOURCE_MD_PATH);
  const noteBytes = fixtureBytes(GATE_NOTE_PATH);
  if (!sourceBytes || !noteBytes) {
    throw new Error("missing CLEAR test fixtures");
  }
  const sources = {
    sourceMdPath: SOURCE_MD_PATH,
    sourceMdSha256: hashUtf8Bytes(sourceBytes),
    gateNotePath: GATE_NOTE_PATH,
    gateNoteSha256: hashUtf8Bytes(noteBytes),
  };
  return {
    verdict: "CLEAR",
    editor: RILEY_NASH_EDITOR,
    clearedAt: "2026-12-01T12:00:00-05:00",
    contentHash: hashClearBinding(sources),
    sources,
  };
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
    factGate: rileyClearance(),
    ...overrides,
  };
}

function ctx(
  articles: InsightArticle[],
  records: Record<string, InsightPublishRecord>,
  now: Date = MIGRATION_NOW,
): InsightPublishContext {
  return { articles, records, now, readSourceBytes: fixtureBytes };
}

describe("insights publishing workflow", () => {
  it("fails closed when clearance is missing", () => {
    const article = sampleArticle({ slug: "missing-clearance" });
    const record = clearedRecord(article, { factGate: null });
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctx([article], { [article.slug]: record }),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("missing_clearance");
  });

  it("fails closed when source .md bytes change after CLEAR", () => {
    const article = sampleArticle({ slug: "edited-after-clear" });
    const record = clearedRecord(article);
    const mutated: InsightPublishContext = {
      ...ctx([article], { [article.slug]: record }),
      readSourceBytes: (rel) => {
        if (rel === SOURCE_MD_PATH) {
          return Buffer.from("mutated source after CLEAR\n");
        }
        return fixtureBytes(rel);
      },
    };
    const view = evaluateInsightForReaders(article.slug, "anonymous", mutated);
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("clearance_hash_mismatch");
  });

  it("rejects CLEAR from any editor other than Riley Nash", () => {
    const article = sampleArticle({ slug: "wrong-editor" });
    const record = clearedRecord(article, {
      factGate: {
        ...rileyClearance(),
        editor: "Casey Voss" as typeof RILEY_NASH_EDITOR,
      },
    });
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctx([article], { [article.slug]: record }),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("invalid_clearance");
  });

  it("rejects CLEAR missing a filed source or gate-note path", () => {
    const article = sampleArticle({ slug: "missing-sources" });
    const gate = rileyClearance();
    const record = clearedRecord(article, {
      factGate: {
        ...gate,
        sources: {
          ...gate.sources,
          sourceMdPath: "",
          gateNotePath: "",
        },
      },
    });
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctx([article], { [article.slug]: record }),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("invalid_clearance");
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
      },
    };
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctx([article], { [article.slug]: record }),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("invalid_clearance");
  });

  it("hides scheduled notes before publishAt and shows them after", () => {
    const article = sampleArticle({ slug: "scheduled-note" });
    const record = clearedRecord(article, {
      state: "scheduled",
      publishAt: "2027-01-15T12:00:00-05:00",
    });
    const records = { [article.slug]: record };

    const before = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctx([article], records, new Date("2027-01-15T11:59:00-05:00")),
    );
    expect(before.ok).toBe(false);
    if (!before.ok) expect(before.reason).toBe("scheduled");

    const after = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctx([article], records, new Date("2027-01-15T12:00:01-05:00")),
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
    const records = { [article.slug]: record };
    const articles = [article];

    const check = (audience: InsightAudience) =>
      evaluateInsightForReaders(article.slug, audience, ctx(articles, records));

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
      expect(pro.bodyRedacted).toBe(false);
      expect(pro.article.keyPoints).toContain("Pro-only key point unique.");
      expect(JSON.stringify(pro.article.sections)).toContain(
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
      ctx([article], { [article.slug]: record }),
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
      ctx([manual], { [manual.slug]: manualRecord }),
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
      ctx([article], {
        [article.slug]: { ...base, state: "live" } as InsightPublishRecord,
      }),
    );
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.reason).toBe("unknown_state");

    const missing = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctx([article], {
        [article.slug]: {
          ...base,
          state: undefined,
        } as unknown as InsightPublishRecord,
      }),
    );
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.reason).toBe("missing_state");

    const draft = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctx([article], { [article.slug]: { ...base, state: "draft" } }),
    );
    expect(draft.ok).toBe(false);
    if (!draft.ok) expect(draft.reason).toBe("draft");

    const clearedOnly = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctx([article], {
        [article.slug]: { ...base, state: "fact_gate_cleared" },
      }),
    );
    expect(clearedOnly.ok).toBe(false);
    if (!clearedOnly.ok) expect(clearedOnly.reason).toBe("fact_gate_cleared");

    const withdrawn = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctx([article], { [article.slug]: { ...base, state: "withdrawn" } }),
    );
    expect(withdrawn.ok).toBe(false);
    if (!withdrawn.ok) expect(withdrawn.reason).toBe("withdrawn");

    const noRecord = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctx([article], {}),
    );
    expect(noRecord.ok).toBe(false);
    if (!noRecord.ok) expect(noRecord.reason).toBe("missing_record");
  });

  it("migrates existing articles as LEGACY_GRANDFATHERED, never CLEAR", () => {
    const catalog = [...DOCTRINE, ...DESK_NOTES];
    const catalogSlugs = new Set(catalog.map((a) => a.slug));
    const registrySlugs = Object.keys(INSIGHT_PUBLISH_REGISTRY);

    expect(registrySlugs.sort()).toEqual([...catalogSlugs].sort());
    expect([...LEGACY_GRANDFATHERED_SLUGS].sort()).toEqual(
      [...catalogSlugs].sort(),
    );
    expect(DOCTRINE).toHaveLength(10);
    expect(DESK_NOTES).toHaveLength(5);
    expect(CURRENT_DOCTRINE_SLUGS).toHaveLength(4);
    expect(ARCHIVED_DOCTRINE_SLUGS).toHaveLength(6);

    const context = ctx(catalog, INSIGHT_PUBLISH_REGISTRY, MIGRATION_NOW);

    for (const article of catalog) {
      const record = INSIGHT_PUBLISH_REGISTRY[article.slug];
      expect(record).toBeTruthy();
      expect(record.migration).toBe("legacy-published-20261231");
      expect(record.legacy?.status).toBe(LEGACY_GRANDFATHER_STATUS);
      expect(record.factGate).toBeUndefined();

      const anonymous = evaluateInsightForReaders(
        article.slug,
        "anonymous",
        context,
      );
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
        (e) => e.path === "/insights/doctrine/make-our-number-first",
      ),
    ).toBe(false);
    expect(sitemap.every((e) => e.tier === "free")).toBe(true);

    for (const audience of ["anonymous", "free"] as const) {
      const docs = listSearchableInsightDocuments(
        audience,
        ctx([...DOCTRINE, ...DESK_NOTES], INSIGHT_PUBLISH_REGISTRY),
      );
      const blob = JSON.stringify(docs);
      expect(blob).not.toContain(PRO_BODY_SNIPPET);
      expect(docs.some((d) => d.slug === "mlb-injury-reprice-logic")).toBe(
        false,
      );
      expect(docs.some((d) => d.kind === "desk-note")).toBe(false);
      expect(docs.some((d) => d.slug === "make-our-number-first")).toBe(false);
    }

    const publicSitemap = buildPublicSitemap();
    const paths = publicSitemap.map((e) => e.path);
    expect(paths).toContain("/insights/doctrine/threshold-discipline");
    expect(paths).not.toContain("/insights/doctrine/make-our-number-first");
    expect(paths).not.toContain("/insights/notes/cfb-survivor-trap-spots");
    expect(paths).not.toContain("/insights/notes/mlb-injury-reprice-logic");
    expect(JSON.stringify(publicSitemap)).not.toContain(PRO_BODY_SNIPPET);
  });

  it("does not treat expired August desk notes as This Week", () => {
    const { current, archived } = listReadableInsights(
      "anonymous",
      "desk-note",
      ctx([...DOCTRINE, ...DESK_NOTES], INSIGHT_PUBLISH_REGISTRY),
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
    expect(JSON.stringify(item)).not.toContain(PRO_BODY_SNIPPET);
  });

  it("noindexes Pro and archived notes and prefixes archived metadata", () => {
    const pro = evaluateInsightForReaders(
      "mlb-injury-reprice-logic",
      "anonymous",
      ctx([...DOCTRINE, ...DESK_NOTES], INSIGHT_PUBLISH_REGISTRY),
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
      ctx([...DOCTRINE, ...DESK_NOTES], INSIGHT_PUBLISH_REGISTRY),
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
});
