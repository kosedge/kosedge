import type { Metadata } from "next";
import { noIndexMetadata, publicPageMetadata } from "@/lib/seo";
import { publicInsightDescription } from "./payload";
import type { InsightReaderView } from "./types";

export function insightRouteMetadata(view: InsightReaderView): Metadata {
  if (!view.ok) {
    return noIndexMetadata({ title: "Insights" });
  }
  const article = view.article;
  const path =
    article.kind === "doctrine"
      ? `/insights/doctrine/${article.slug}`
      : `/insights/notes/${article.slug}`;
  const index = view.visibility === "current" && article.tier === "free";
  return publicPageMetadata({
    title:
      article.kind === "doctrine"
        ? `${article.title} — Doctrine`
        : `${article.title} — Insights`,
    description: publicInsightDescription(article),
    path,
    index,
  });
}
