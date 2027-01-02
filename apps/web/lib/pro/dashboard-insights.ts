import { getAllDeskNotes, getDoctrineArticles } from "@/lib/insights/content";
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

function articleHref(article: InsightArticle): string {
  return article.kind === "doctrine"
    ? `/insights/doctrine/${article.slug}`
    : `/insights/notes/${article.slug}`;
}

function toCard(article: InsightArticle): DashboardInsight {
  return {
    slug: article.slug,
    title: article.title,
    kind: article.kind,
    updatedAt: article.updatedAt,
    href: articleHref(article),
    sports: article.sports ?? [],
    bottomLine: article.bottomLine,
  };
}

function matchesSports(article: InsightArticle, sports: SportKey[]): boolean {
  if (sports.length === 0) return true;
  if (!article.sports || article.sports.length === 0) return true;
  return article.sports.some((s) => sports.includes(s));
}

/** Latest desk notes (and doctrine fallback) from the published Insights set. */
export function listDashboardInsights(
  sports: SportKey[],
  limit = 5,
): DashboardInsight[] {
  const notes = getAllDeskNotes().filter((n) => matchesSports(n, sports));
  const cards = notes.map(toCard);
  if (cards.length >= limit) return cards.slice(0, limit);

  const doctrine = getDoctrineArticles()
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
