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
  const currentArticles = current
    .filter((v) => v.ok)
    .map((v) => (v.ok ? v.article : null))
    .filter((a): a is NonNullable<typeof a> => a != null);
  const archivedArticles = archived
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
        How the Kos Edge desk thinks about price and discipline.
      </p>

      <div className="mt-6 grid gap-4">
        {currentArticles.map((article) => (
          <InsightCard
            key={article.slug}
            article={toInsightListItem(article)}
          />
        ))}
      </div>

      {archivedArticles.length > 0 && (
        <section className="mt-12">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-kos-text/50">
            Archived
          </h2>
          <p className="mt-2 text-sm text-kos-text/60">
            Not current desk copy.
          </p>
          <div className="mt-4 grid gap-4">
            {archivedArticles.map((article) => (
              <InsightCard
                key={article.slug}
                article={toInsightListItem(article)}
                archived
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
