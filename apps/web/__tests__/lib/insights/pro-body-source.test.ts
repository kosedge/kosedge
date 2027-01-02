import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getFeaturedDeskNote } from "@/lib/insights/content";
import { DESK_NOTES } from "@/lib/insights/content/desk-notes";
import { DOCTRINE } from "@/lib/insights/content/doctrine";
import type { InsightArticle } from "@/lib/insights/types";
import { listDashboardInsights } from "@/lib/pro/dashboard-insights";
import {
  CURRENT_PRO_INSIGHT_SLUGS,
  evaluateInsightForReaders,
  featuredInsightSummary,
  hashRenderedCatalog,
  hashUtf8Bytes,
  insightApiDocument,
  insightDocumentContainsBody,
  INSIGHTS_PRO_BODY_PRIVATE_URL_ENV,
  INSIGHTS_PRO_BODY_SOURCE_ENV,
  LEGACY_GRANDFATHER_STATUS,
  listPublicSitemapInsightEntries,
  listSearchableInsightDocuments,
  parseProBodySourceId,
  PRO_ARTICLE_COMING_SOON,
  publicInsightDocument,
  redactInsightBody,
  resolveProBodySource,
  resolveProBodySourceId,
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
    proBodySource?: string | null;
    honorFixtureClearances?: boolean;
  } = {},
): InsightPublishContext {
  const pathName = record.attestationPath ?? ATTESTATION_PATH;
  const json = JSON.stringify(attestationFor(article, record));
  return {
    articles: [article],
    records: { [article.slug]: record },
    now: opts.now ?? MIGRATION_NOW,
    honorFixtureClearances: opts.honorFixtureClearances,
    proBodySource: opts.proBodySource,
    readSourceBytes: (rel) => {
      if (rel === pathName) return Buffer.from(json);
      return fixtureBytes(rel);
    },
  };
}

function liveCtx(proBodySource?: string | null): InsightPublishContext {
  return {
    articles: [...DOCTRINE, ...DESK_NOTES],
    records: INSIGHT_PUBLISH_REGISTRY,
    now: MIGRATION_NOW,
    proBodySource,
  };
}

const PRO_ARTICLE = sampleArticle({
  slug: "pro-gated-note",
  tier: "pro",
  keyPoints: ["Pro-only key point unique."],
  sections: [{ heading: "Pro body", blocks: ["Pro-only section unique."] }],
  teaser: "Pro teaser only.",
});

describe("ProBodySource selection", () => {
  const prevSource = process.env[INSIGHTS_PRO_BODY_SOURCE_ENV];
  const prevNode = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = prevNode;
    if (prevSource === undefined) {
      delete process.env[INSIGHTS_PRO_BODY_SOURCE_ENV];
    } else {
      process.env[INSIGHTS_PRO_BODY_SOURCE_ENV] = prevSource;
    }
  });

  it("maps missing, blank, and unknown values to none", () => {
    expect(parseProBodySourceId(undefined)).toBe("none");
    expect(parseProBodySourceId(null)).toBe("none");
    expect(parseProBodySourceId("")).toBe("none");
    expect(parseProBodySourceId("  ")).toBe("none");
    expect(parseProBodySourceId("s3")).toBe("none");
    expect(parseProBodySourceId("blob")).toBe("none");
    expect(parseProBodySourceId("vercel-blob")).toBe("none");
    expect(resolveProBodySourceId(undefined, "production")).toBe("none");
    expect(resolveProBodySourceId("unknown", "test")).toBe("none");
  });

  it("fails closed to none when the env is missing in production", () => {
    delete process.env[INSIGHTS_PRO_BODY_SOURCE_ENV];
    process.env.NODE_ENV = "production";
    expect(resolveProBodySourceId(undefined, "production")).toBe("none");
    const source = resolveProBodySource(undefined, "production");
    expect(source.id).toBe("none");
    expect(source.servesProBodies()).toBe(false);

    const record = clearedRecord(PRO_ARTICLE);
    const view = evaluateInsightForReaders(
      PRO_ARTICLE.slug,
      "pro",
      ctxForClear(PRO_ARTICLE, record, { honorFixtureClearances: true }),
    );
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(view.bodyWithheld).toBe(true);
    expect(JSON.stringify(view.article)).not.toContain(
      "Pro-only section unique.",
    );
  });

  it("selects none when INSIGHTS_PRO_BODY_SOURCE=none", () => {
    const source = resolveProBodySource("none", "production");
    expect(source.id).toBe("none");
    const served = source.apply(PRO_ARTICLE);
    expect(served.keyPoints).toEqual([]);
    expect(served.sections).toEqual([]);
    expect(served.whatToDo).toEqual([]);
    expect(served.bottomLine).toBe("");
    expect(served.title).toBe(PRO_ARTICLE.title);
    expect(served.teaser).toBe(PRO_ARTICLE.teaser);
  });

  it("selects local-dev outside production and serves catalog bodies", () => {
    const source = resolveProBodySource("local-dev", "test");
    expect(source.id).toBe("local-dev");
    expect(source.servesProBodies()).toBe(true);
    expect(source.apply(PRO_ARTICLE).sections).toEqual(PRO_ARTICLE.sections);

    const record = clearedRecord(PRO_ARTICLE);
    const view = evaluateInsightForReaders(
      PRO_ARTICLE.slug,
      "pro",
      ctxForClear(PRO_ARTICLE, record, { proBodySource: "local-dev" }),
    );
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(view.bodyWithheld).toBe(false);
    expect(view.bodyRedacted).toBe(false);
    expect(view.article.keyPoints).toContain("Pro-only key point unique.");
  });

  it("rejects local-dev when NODE_ENV is production", () => {
    process.env.NODE_ENV = "production";
    process.env[INSIGHTS_PRO_BODY_SOURCE_ENV] = "local-dev";
    expect(resolveProBodySourceId("local-dev", "production")).toBe("none");
    const source = resolveProBodySource("local-dev", "production");
    expect(source.id).toBe("none");

    const record = clearedRecord(PRO_ARTICLE);
    const view = evaluateInsightForReaders(
      PRO_ARTICLE.slug,
      "pro",
      ctxForClear(PRO_ARTICLE, record, {
        proBodySource: "local-dev",
        honorFixtureClearances: true,
      }),
    );
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(view.bodyWithheld).toBe(true);
    expect(JSON.stringify(view.article)).not.toContain(
      "Pro-only section unique.",
    );
  });

  it("private stub never fetches, never reads credentials, and withholds bodies", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    process.env[INSIGHTS_PRO_BODY_PRIVATE_URL_ENV] =
      "https://example.invalid/pro-bodies";
    process.env.INSIGHTS_PRO_BODY_PRIVATE_TOKEN = "not-a-real-secret";

    const source = resolveProBodySource("private", "production");
    expect(source.id).toBe("private");
    expect(source.servesProBodies()).toBe(false);
    const served = source.apply(PRO_ARTICLE);
    expect(served.sections).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();

    const record = clearedRecord(PRO_ARTICLE);
    const view = evaluateInsightForReaders(
      PRO_ARTICLE.slug,
      "pro",
      ctxForClear(PRO_ARTICLE, record, { proBodySource: "private" }),
    );
    expect(view.ok).toBe(true);
    if (view.ok) expect(view.bodyWithheld).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();

    delete process.env[INSIGHTS_PRO_BODY_PRIVATE_URL_ENV];
    delete process.env.INSIGHTS_PRO_BODY_PRIVATE_TOKEN;
    vi.unstubAllGlobals();
  });
});

describe("Pro page and API under none", () => {
  it("never returns a Pro body to any audience, including pro", () => {
    const record = clearedRecord(PRO_ARTICLE);
    const context = ctxForClear(PRO_ARTICLE, record, {
      proBodySource: "none",
    });

    for (const audience of ["anonymous", "free", "pro"] as InsightAudience[]) {
      const view = evaluateInsightForReaders(
        PRO_ARTICLE.slug,
        audience,
        context,
      );
      expect(view.ok).toBe(true);
      if (!view.ok) continue;
      expect(view.bodyWithheld).toBe(true);
      expect(view.article.title).toBe(PRO_ARTICLE.title);
      expect(view.article.teaser).toBe(PRO_ARTICLE.teaser);
      expect(view.article.keyPoints).toEqual([]);
      expect(view.article.sections).toEqual([]);
      expect(view.article.whatToDo).toEqual([]);
      expect(view.article.bottomLine).toBe("");
      expect(JSON.stringify(view.article)).not.toContain(
        "Pro-only section unique.",
      );
      expect(JSON.stringify(view.article)).not.toContain(
        PRO_ARTICLE.bottomLine,
      );

      const api = insightApiDocument(view);
      expect(api.ok).toBe(true);
      expect(api.bodyWithheld).toBe(true);
      expect(insightDocumentContainsBody(api)).toBe(false);
      expect(JSON.stringify(api)).not.toContain("Pro-only section unique.");
      expect(JSON.stringify(api)).not.toContain("Pro-only key point unique.");
    }
  });

  it("does not change CLEAR / LEGACY hash binding when withholding", () => {
    const live = liveCtx("none");
    for (const slug of CURRENT_PRO_INSIGHT_SLUGS) {
      const article = DESK_NOTES.find((a) => a.slug === slug);
      expect(article).toBeTruthy();
      const record = INSIGHT_PUBLISH_REGISTRY[slug];
      expect(record.legacy?.status).toBe(LEGACY_GRANDFATHER_STATUS);
      const view = evaluateInsightForReaders(slug, "pro", live);
      expect(view.ok).toBe(true);
      if (!view.ok) continue;
      expect(view.bodyWithheld).toBe(true);
      expect(JSON.stringify(view.article)).not.toContain(PRO_BODY_SNIPPET);
      expect(hashRenderedCatalog(article!, record)).toBe(
        record.legacy?.contentHash,
      );
    }
  });

  it("leaves free articles unchanged under none", () => {
    const article = sampleArticle({ slug: "free-under-none", tier: "free" });
    const record = clearedRecord(article);
    const view = evaluateInsightForReaders(
      article.slug,
      "anonymous",
      ctxForClear(article, record, { proBodySource: "none" }),
    );
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(view.bodyWithheld).toBe(false);
    expect(view.bodyRedacted).toBe(false);
    expect(view.article.sections[0]?.blocks[0]).toBe(
      "Synthetic body sentence unique to this fixture.",
    );
  });
});

describe("sitemap / search / OG stay free of Pro bodies", () => {
  it("does not leak Pro bodies from sitemap, search, or metadata under none or local-dev", () => {
    for (const source of ["none", "local-dev", undefined] as const) {
      const ctx = liveCtx(source);
      const sitemap = listPublicSitemapInsightEntries(MIGRATION_NOW);
      expect(JSON.stringify(sitemap)).not.toContain(PRO_BODY_SNIPPET);
      expect(sitemap.every((e) => e.tier === "free")).toBe(true);
      expect(
        sitemap.some((e) => e.path.includes("mlb-injury-reprice-logic")),
      ).toBe(false);

      for (const audience of ["anonymous", "free"] as const) {
        const docs = listSearchableInsightDocuments(audience, ctx);
        expect(JSON.stringify(docs)).not.toContain(PRO_BODY_SNIPPET);
        expect(docs.some((d) => d.slug === "mlb-injury-reprice-logic")).toBe(
          false,
        );
      }

      const publicSitemap = buildPublicSitemap();
      expect(JSON.stringify(publicSitemap)).not.toContain(PRO_BODY_SNIPPET);
      expect(
        publicSitemap.some((e) =>
          e.path.includes("/insights/notes/mlb-injury-reprice-logic"),
        ),
      ).toBe(false);

      const pro = evaluateInsightForReaders(
        "mlb-injury-reprice-logic",
        "anonymous",
        ctx,
      );
      const meta = insightRouteMetadata(pro);
      expect(JSON.stringify(meta)).not.toContain(PRO_BODY_SNIPPET);
      expect(String(meta.description ?? "")).not.toContain(PRO_BODY_SNIPPET);
      expect(JSON.stringify(meta.openGraph ?? {})).not.toContain(
        PRO_BODY_SNIPPET,
      );

      const raw = DESK_NOTES.find(
        (n) => n.slug === "mlb-injury-reprice-logic",
      )!;
      expect(
        insightDocumentContainsBody(publicInsightDocument(raw, "anonymous")),
      ).toBe(false);
    }
  });

  it("documents the coming-soon copy used on the Pro page", () => {
    expect(PRO_ARTICLE_COMING_SOON).toBe("Pro article coming soon");
  });
});

describe("Pro bottomLine is withheld after hashing", () => {
  const UNIQUE_BOTTOM = "UNIQUE_PRO_BOTTOM_LINE_MUST_NOT_LEAK_xyz";

  function currentProArticle(): InsightArticle {
    return sampleArticle({
      slug: "sim-current-pro-note",
      tier: "pro",
      title: "Simulated current Pro note",
      updatedAt: "2026-12-30",
      bottomLine: UNIQUE_BOTTOM,
      teaser: "Public teaser only for sim current pro.",
      keyPoints: ["Secret key point"],
      sections: [{ heading: "Secret", blocks: ["Secret body paragraph."] }],
    });
  }

  function currentProCtx(article: InsightArticle): InsightPublishContext {
    const record = clearedRecord(article, {
      publishAt: "2026-12-30T12:00:00-05:00",
      expiresAt: null,
      reviewBy: null,
    });
    return ctxForClear(article, record, {
      proBodySource: "none",
      honorFixtureClearances: true,
    });
  }

  it("does not emit bottomLine in evaluate, API, search, dashboard, hub, or cards", () => {
    const article = currentProArticle();
    const ctx = currentProCtx(article);
    expect(hashRenderedCatalog(article, ctx.records[article.slug])).toMatch(
      /^[a-f0-9]{64}$/,
    );

    const stripped = redactInsightBody(article);
    expect(stripped.bottomLine).toBe("");
    expect(JSON.stringify(stripped)).not.toContain(UNIQUE_BOTTOM);

    const served = resolveProBodySource("none", "test").apply(article);
    expect(served.bottomLine).toBe("");
    expect(JSON.stringify(served)).not.toContain(UNIQUE_BOTTOM);

    for (const audience of ["anonymous", "free", "pro"] as InsightAudience[]) {
      const view = evaluateInsightForReaders(article.slug, audience, ctx);
      expect(view.ok).toBe(true);
      if (!view.ok) continue;
      expect(view.bodyWithheld).toBe(true);
      expect(JSON.stringify(view.article)).not.toContain(UNIQUE_BOTTOM);
      expect(JSON.stringify(insightApiDocument(view))).not.toContain(
        UNIQUE_BOTTOM,
      );
    }

    const docs = listSearchableInsightDocuments("pro", ctx);
    expect(JSON.stringify(docs)).not.toContain(UNIQUE_BOTTOM);
    const simDoc = docs.find((d) => d.slug === article.slug);
    expect(simDoc).toBeTruthy();
    expect(simDoc?.bottomLine).toBeNull();

    const cards = listDashboardInsights([], 5, ctx);
    expect(JSON.stringify(cards)).not.toContain(UNIQUE_BOTTOM);
    expect(cards.some((c) => c.slug === article.slug)).toBe(true);

    const featured = getFeaturedDeskNote(ctx);
    expect(featured).toBeTruthy();
    expect(featuredInsightSummary(featured!)).not.toContain(UNIQUE_BOTTOM);
    expect(JSON.stringify(featured)).not.toContain(UNIQUE_BOTTOM);

    expect(JSON.stringify(toInsightListItem(article))).not.toContain(
      UNIQUE_BOTTOM,
    );

    const hub = readFileSync(
      path.join(__dirname, "../../../components/ProWelcomeHub.tsx"),
      "utf8",
    );
    expect(hub).not.toContain("deskNote.bottomLine");
    expect(hub).toContain("featuredInsightSummary");

    const doctrineList = readFileSync(
      path.join(__dirname, "../../../app/(docs)/insights/doctrine/page.tsx"),
      "utf8",
    );
    expect(doctrineList).toContain("comingSoon={v.bodyWithheld}");

    const sportPage = readFileSync(
      path.join(
        __dirname,
        "../../../app/(docs)/insights/sports/[sport]/page.tsx",
      ),
      "utf8",
    );
    expect(sportPage).toContain("comingSoon={v.bodyWithheld}");
  });
});
