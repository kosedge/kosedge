import InsightsHeader from "@/components/insights/InsightsHeader";
import InsightCard from "@/components/insights/InsightCard";
import { listReadableInsights } from "@/lib/insights/publishing/evaluate";
import { toInsightListItem } from "@/lib/insights/publishing/payload";
import type { InsightVisibleView } from "@/lib/insights/publishing/types";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Insights — Doctrine",
  description:
    "KosEdge house rules: fair-first process, thresholds, CLV as diagnostic, bankroll, and more. Free philosophy for the desk.",
  path: "/insights/doctrine",
});

export default function DoctrineLibraryPage() {
  const { current, archived } = listReadableInsights("anonymous", "doctrine");
  const currentViews = current.filter((v): v is InsightVisibleView => v.ok);
  const archivedViews = archived.filter((v): v is InsightVisibleView => v.ok);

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
        {currentViews.map((v) => (
          <InsightCard
            key={v.slug}
            article={toInsightListItem(v.article)}
            teaserOnly={v.bodyRedacted}
            comingSoon={v.bodyWithheld}
          />
        ))}
      </div>

      {archivedViews.length > 0 && (
        <section className="mt-12">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-kos-text/50">
            Archived
          </h2>
          <p className="mt-2 text-sm text-kos-text/60">
            Not current desk copy.
          </p>
          <div className="mt-4 grid gap-4">
            {archivedViews.map((v) => (
              <InsightCard
                key={v.slug}
                article={toInsightListItem(v.article)}
                teaserOnly={v.bodyRedacted}
                comingSoon={v.bodyWithheld}
                archived
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
