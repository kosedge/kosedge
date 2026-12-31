import type { Metadata } from "next";
import { noIndexMetadata, publicPageMetadata } from "@/lib/seo";
import { prefixArchivedMetadata } from "./copy";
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
  const title =
    article.kind === "doctrine"
      ? `${article.title} — Doctrine`
      : `${article.title} — Insights`;
  const description = publicInsightDescription(article);
  const archived = view.visibility === "archived";
  return publicPageMetadata({
    title: archived ? prefixArchivedMetadata(title) : title,
    description: archived ? prefixArchivedMetadata(description) : description,
    path,
    index,
  });
}
