import Link from "next/link";
import UpgradeCta from "@/components/subscription/UpgradeCta";
import type { InsightArticle } from "@/lib/insights/types";
import { formatInsightDate, sportLabel } from "@/lib/insights/format";
import { PRO_ARTICLE_COMING_SOON } from "@/lib/insights/publishing/copy";

function hrefFor(article: InsightArticle): string {
  if (article.kind === "doctrine") {
    return `/insights/doctrine/${article.slug}`;
  }
  return `/insights/notes/${article.slug}`;
}

export default function InsightCard({
  article,
  teaserOnly = false,
  archived = false,
  comingSoon = false,
}: {
  article: InsightArticle;
  /** Show teaser + Pro CTA instead of bottom line deep dive. */
  teaserOnly?: boolean;
  archived?: boolean;
  /** Pro body is not served — list title/teaser only, no upgrade CTA. */
  comingSoon?: boolean;
}) {
  const href = hrefFor(article);
  const withheld = comingSoon;
  const showComingSoon = withheld && !archived;
  const summary =
    withheld || teaserOnly ? (article.teaser ?? "") : article.bottomLine;

  return (
    <article className="rounded-2xl border border-kos-border bg-kos-surface/40 p-5 transition hover:border-kos-gold/35">
      <div className="flex flex-wrap items-center gap-2 text-xs text-kos-text/70">
        <time dateTime={article.updatedAt}>
          {formatInsightDate(article.updatedAt)}
        </time>
        {article.sports?.map((s) => (
          <span
            key={s}
            className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-medium text-kos-text/70"
          >
            {sportLabel(s)}
          </span>
        ))}
        {article.kind === "doctrine" && (
          <span className="rounded-md border border-kos-gold/25 bg-kos-gold/10 px-1.5 py-0.5 font-medium text-kos-gold">
            Doctrine
          </span>
        )}
        {article.tier === "pro" && (
          <span className="rounded-md border border-kos-green/30 bg-kos-green/10 px-1.5 py-0.5 font-medium text-kos-green">
            Pro
          </span>
        )}
        {archived && (
          <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-medium text-amber-100/80">
            Archived
          </span>
        )}
      </div>

      <h2 className="mt-3 text-xl font-semibold tracking-tight text-kos-text">
        <Link href={href} className="hover:text-kos-gold transition-colors">
          {article.title}
        </Link>
      </h2>

      <p className="mt-2 text-sm leading-6 text-kos-text/75">{summary}</p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Link
          href={href}
          className="text-sm font-semibold text-kos-gold hover:underline"
        >
          {showComingSoon || teaserOnly ? "Preview →" : "Read →"}
        </Link>
        {showComingSoon ? (
          <span
            data-testid="pro-article-coming-soon"
            className="text-xs text-kos-text/55"
          >
            {PRO_ARTICLE_COMING_SOON}
          </span>
        ) : (
          !archived &&
          teaserOnly && <UpgradeCta intent="learn" variant="compact" />
        )}
      </div>
    </article>
  );
}
