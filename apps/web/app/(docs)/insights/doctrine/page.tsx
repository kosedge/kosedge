import InsightsHeader from "@/components/insights/InsightsHeader";
import InsightCard from "@/components/insights/InsightCard";
import { listReadableInsights } from "@/lib/insights/publishing/evaluate";
import { toInsightListItem } from "@/lib/insights/publishing/payload";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Insights — Doctrine",
  description:
    "KosEdge house rules: fair-first process, thresholds, CLV as diagnostic, bankroll, and more. Free philosophy for the desk.",
  path: "/insights/doctrine",
});

export default function DoctrineLibraryPage() {
  const { current, archived } = listReadableInsights("anonymous", "doctrine");
  const articles = [...current, ...archived]
    .filter((v) => v.ok)
    .map((v) => (v.ok ? v.article : null))
    .filter((a): a is NonNullable<typeof a> => a != null);

  return (
    <main
      id="main-content"
      className="mx-auto max-w-4xl px-5 py-12 sm:px-6 sm:py-14"
    >
      <InsightsHeader active="doctrine" />

      <p className="mt-8 text-sm text-kos-text/60">
        {articles.length} pillars · updated for the live desk · no public module
        numbers
      </p>

      <div className="mt-6 grid gap-4">
        {articles.map((article) => (
          <InsightCard
            key={article.slug}
            article={toInsightListItem(article)}
          />
        ))}
      </div>
    </main>
  );
}
