import { describe, expect, it } from "vitest";
import { DESK_NOTES } from "@/lib/insights/content/desk-notes";
import { DOCTRINE } from "@/lib/insights/content/doctrine";
import { getFeaturedDeskNote } from "@/lib/insights/content";
import type { InsightArticle } from "@/lib/insights/types";
import {
  evaluateInsightForReaders,
  hashInsightContent,
  insightDocumentContainsBody,
  listPublicSitemapInsightEntries,
  listReadableInsights,
  listSearchableInsightDocuments,
  publicInsightDocument,
  toInsightListItem,
  INSIGHT_PUBLISH_REGISTRY,
  type InsightAudience,
  type InsightPublishContext,
  type InsightPublishRecord,
} from "@/lib/insights/publishing";
import { insightRouteMetadata } from "@/lib/insights/publishing/metadata";
import { buildPublicSitemap } from "@/lib/seo";

const MIGRATION_NOW = new Date("2026-12-31T18:00:00-05:00");
const PRO_BODY_SNIPPET =
  "Steam without a fair update is how you buy the wrong side of the news.";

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
    factGate: {
      contentHash: hashInsightContent(article),
      clearedAt: "2026-12-01T12:00:00-05:00",
      editor: "riley-nash",
      verdict: "CLEAR",
    },
    ...overrides,
  };
}

function ctx(
  articles: InsightArticle[],
  records: Record<string, InsightPublishRecord>,
  now: Date = MIGRATION_NOW,
): InsightPublishContext {
  return { articles, records, now };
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

  it("fails closed when content changes after CLEAR", () => {
    const article = sampleArticle({ slug: "edited-after-clear" });
    const record = clearedRecord(article);
    const edited = { ...article, title: "Edited title after CLEAR" };
    const view = evaluateInsightForReaders(
      edited.slug,
      "anonymous",
      ctx([edited], { [edited.slug]: record }),
    );
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.reason).toBe("clearance_hash_mismatch");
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

  it("marks expired notes archived instead of current", () => {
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

  it("migrates every existing live article with a matching content hash", () => {
    const catalog = [...DOCTRINE, ...DESK_NOTES];
    const catalogSlugs = new Set(catalog.map((a) => a.slug));
    const registrySlugs = Object.keys(INSIGHT_PUBLISH_REGISTRY);

    expect(registrySlugs.sort()).toEqual([...catalogSlugs].sort());
    expect(DOCTRINE).toHaveLength(10);
    expect(DESK_NOTES).toHaveLength(5);

    const context = ctx(catalog, INSIGHT_PUBLISH_REGISTRY, MIGRATION_NOW);

    for (const article of catalog) {
      const record = INSIGHT_PUBLISH_REGISTRY[article.slug];
      expect(record).toBeTruthy();
      expect(record.migration).toBe("legacy-published-20261231");
      expect(record.factGate?.contentHash).toBe(hashInsightContent(article));
      expect(record.factGate?.verdict).toBe("CLEAR");

      const anonymous = evaluateInsightForReaders(
        article.slug,
        "anonymous",
        context,
      );
      expect(anonymous.ok).toBe(true);
      if (!anonymous.ok) continue;

      if (article.kind === "doctrine") {
        expect(anonymous.visibility).toBe("current");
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
    }

    const publicSitemap = buildPublicSitemap();
    const paths = publicSitemap.map((e) => e.path);
    expect(paths).toContain("/insights/doctrine/threshold-discipline");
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

  it("noindexes Pro and archived notes in public metadata", () => {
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

    const doctrine = evaluateInsightForReaders(
      "threshold-discipline",
      "anonymous",
      ctx([...DOCTRINE, ...DESK_NOTES], INSIGHT_PUBLISH_REGISTRY),
    );
    const doctrineMeta = insightRouteMetadata(doctrine);
    expect(doctrineMeta.robots).toEqual({ index: true, follow: true });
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
});
