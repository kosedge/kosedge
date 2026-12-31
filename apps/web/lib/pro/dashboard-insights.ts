import {
  insightHref,
  listReadableInsights,
} from "@/lib/insights/publishing/evaluate";
import type { InsightArticle } from "@/lib/insights/types";
import type { SportKey } from "@/lib/sports";

export type DashboardInsight = {
  slug: string;
  title: string;
  kind: InsightArticle["kind"];
  updatedAt: string;
  href: string;
  sports: SportKey[];
  bottomLine: string;
};

function toCard(article: InsightArticle): DashboardInsight {
  return {
    slug: article.slug,
    title: article.title,
    kind: article.kind,
    updatedAt: article.updatedAt,
    href: insightHref(article),
    sports: article.sports ?? [],
    bottomLine: article.bottomLine,
  };
}

function matchesSports(article: InsightArticle, sports: SportKey[]): boolean {
  if (sports.length === 0) return true;
  if (!article.sports || article.sports.length === 0) return true;
  return article.sports.some((s) => sports.includes(s));
}

function visibleArticles(kind: InsightArticle["kind"]): InsightArticle[] {
  const { current } = listReadableInsights("pro", kind);
  const articles: InsightArticle[] = [];
  for (const view of current) {
    if (view.ok) articles.push(view.article);
  }
  return articles;
}

/** Latest current desk notes (doctrine fallback) from the published Insights set. */
export function listDashboardInsights(
  sports: SportKey[],
  limit = 5,
): DashboardInsight[] {
  const notes = visibleArticles("desk-note").filter((n) =>
    matchesSports(n, sports),
  );
  const cards = notes.map(toCard);
  if (cards.length >= limit) return cards.slice(0, limit);

  const doctrine = visibleArticles("doctrine")
    .filter((d) => matchesSports(d, sports))
    .map(toCard);
  const seen = new Set(cards.map((c) => c.slug));
  for (const d of doctrine) {
    if (seen.has(d.slug)) continue;
    cards.push(d);
    if (cards.length >= limit) break;
  }
  return cards;
}
