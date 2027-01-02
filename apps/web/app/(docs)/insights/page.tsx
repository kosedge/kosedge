import Link from "next/link";
import InsightsHeader from "@/components/insights/InsightsHeader";
import InsightCard from "@/components/insights/InsightCard";
import UpgradeCta from "@/components/subscription/UpgradeCta";
import { FunnelPageView } from "@/lib/analytics/FunnelPageView";
import { getEntitledProAccessState } from "@/lib/auth/pro";
import { insightAudienceFromProState } from "@/lib/insights/publishing/audience";
import { insightsThisWeekEmptyCopy } from "@/lib/insights/publishing/copy";
import { listReadableInsights } from "@/lib/insights/publishing/evaluate";
import { toInsightListItem } from "@/lib/insights/publishing/payload";
import { publicPageMetadata } from "@/lib/seo";
import type { InsightVisibleView } from "@/lib/insights/publishing/types";

export const dynamic = "force-dynamic";

export const metadata = publicPageMetadata({
  title: "Insights — This Week",
  description:
    "Weekly desk notes from KosEdge: market vs model, reprice logic, survivor traps, and process — free teasers and full Pro set.",
  path: "/insights",
});

function visibleOf(
  views: ReturnType<typeof listReadableInsights>["current"],
): InsightVisibleView[] {
  return views.filter((v): v is InsightVisibleView => v.ok);
}

export default async function InsightsThisWeekPage() {
  const audience = insightAudienceFromProState(
    await getEntitledProAccessState(),
  );
  const isPro = audience === "pro";
  const { current, archived } = listReadableInsights(audience, "desk-note");
  const currentVisible = visibleOf(current);
  const archivedVisible = visibleOf(archived);
  const openNotes = currentVisible.filter((v) => v.article.tier === "free");
  const proCurrent = currentVisible.filter((v) => v.article.tier === "pro");
  const archivedOpen = archivedVisible.filter((v) => v.article.tier === "free");
  const archivedPro = archivedVisible.filter((v) => v.article.tier === "pro");
  const emptyCopy = insightsThisWeekEmptyCopy({
    openFreeCount: openNotes.length,
    currentProCount: proCurrent.length,
    archivedCount: archivedVisible.length,
  });

  return (
    <main
      id="main-content"
      className="mx-auto max-w-4xl px-5 py-12 sm:px-6 sm:py-14"
    >
      <FunnelPageView event="free_value_view" surface="insights" />
      <InsightsHeader active="this-week" />

      <div className="mt-8 flex flex-wrap gap-3 text-sm">
        <Link
          href="/edge-board"
          className="rounded-xl border border-kos-border bg-kos-surface/40 px-3 py-2 text-kos-text/80 hover:border-kos-gold/40 hover:text-kos-gold"
        >
          Edge Board
        </Link>
        <Link
          href="/pro/kei-lines"
          className="rounded-xl border border-kos-border bg-kos-surface/40 px-3 py-2 text-kos-text/80 hover:border-kos-gold/40 hover:text-kos-gold"
        >
          KEI Lines
        </Link>
        <Link
          href="/insights/doctrine"
          className="rounded-xl border border-kos-border bg-kos-surface/40 px-3 py-2 text-kos-text/80 hover:border-kos-gold/40 hover:text-kos-gold"
        >
          Doctrine library
        </Link>
      </div>

      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-kos-text/50">
          Open notes
        </h2>
        <div className="mt-4 grid gap-4">
          {openNotes.map((view) => (
            <InsightCard
              key={view.slug}
              article={toInsightListItem(view.article)}
            />
          ))}
          {emptyCopy && <p className="text-kos-text/60">{emptyCopy}</p>}
        </div>
      </section>

      {proCurrent.length > 0 && (
        <section className="mt-12">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-kos-text/50">
              Pro desk notes
            </h2>
            {!isPro && <UpgradeCta intent="learn" variant="compact" />}
          </div>
          <p className="mt-2 text-sm text-kos-text/60">
            Deeper &quot;why this number,&quot; reprice diaries, and archives.
            Philosophy stays free in Doctrine.
          </p>
          <div className="mt-4 grid gap-4">
            {proCurrent.map((view) => (
              <InsightCard
                key={view.slug}
                article={toInsightListItem(view.article)}
                teaserOnly={view.bodyRedacted}
                comingSoon={view.bodyWithheld}
              />
            ))}
          </div>
        </section>
      )}

      {archivedVisible.length > 0 && (
        <section className="mt-12">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-kos-text/50">
            Archived
          </h2>
          <p className="mt-2 text-sm text-kos-text/60">
            Not current desk copy. Kept for the URL.
          </p>
          <div className="mt-4 grid gap-4">
            {archivedOpen.map((view) => (
              <InsightCard
                key={view.slug}
                article={toInsightListItem(view.article)}
                archived
              />
            ))}
            {archivedPro.map((view) => (
              <InsightCard
                key={view.slug}
                article={toInsightListItem(view.article)}
                teaserOnly={view.bodyRedacted}
                comingSoon={view.bodyWithheld}
                archived
              />
            ))}
          </div>
        </section>
      )}

      {!isPro && (
        <div className="mt-12">
          <UpgradeCta intent="learn" variant="banner" showFreeLink />
        </div>
      )}
    </main>
  );
}
