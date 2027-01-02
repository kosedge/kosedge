import type { Metadata } from "next";
import Link from "next/link";
import { formatArticleAttribution } from "@/lib/article-sectionizer";
import {
  fetchLiveNflNews,
  isNflLiveNewsWireEnabled,
} from "@/lib/nfl-espn-news";
import { getAllNflNewsUpdates } from "@/lib/nfl-news-updates";
import { articleShellClasses } from "@/lib/article-prose";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "NFL News & Updates",
    description: isNflLiveNewsWireEnabled()
      ? "Live NFL news wire from ESPN, RotoWire, and ProFootballTalk alongside archived KosEdge desk briefs."
      : "Archived KosEdge desk briefs from the July–August 2026 training camp.",
  };
}

function formatNewsTimestamp(value: string | null): string {
  if (!value) return "";
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
    timeZoneName: "short",
  }).format(new Date(ts));
}

export default async function NflNewsIndexPage() {
  const liveNews = isNflLiveNewsWireEnabled()
    ? await fetchLiveNflNews(20)
    : null;
  const articles = getAllNflNewsUpdates();
  const unavailableSources = liveNews?.unavailableSources ?? [];

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <header>
        <p className={articleShellClasses.eyebrow}>NFL Pro · News & Updates</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-kos-text">
          {liveNews ? "NFL News Wire & Desk Briefs" : "NFL Desk Briefs"}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-kos-text/75">
          {liveNews
            ? "Live NFL headlines from ESPN, RotoWire, and ProFootballTalk, refreshed automatically."
            : "Archived KosEdge desk briefs from the July–August 2026 training camp."}
        </p>
        {liveNews?.asOf ? (
          <p
            className="mt-2 text-xs text-kos-gold/85"
            data-testid="nfl-news-as-of"
          >
            Latest headline published {formatNewsTimestamp(liveNews.asOf)}
            {liveNews.sources.length > 0
              ? " · Sources: " + liveNews.sources.join(", ")
              : ""}
          </p>
        ) : null}
      </header>

      {liveNews ? (
        <section className="mt-8" aria-label="Live NFL news wire">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-kos-gold">
            Live NFL News Wire
          </h2>
          {unavailableSources.length > 0 ? (
            <div
              className="mt-3 space-y-1 text-sm text-amber-200"
              data-testid="nfl-news-unavailable-sources"
            >
              {unavailableSources.map((source) => (
                <p key={source}>{source} news is temporarily unavailable.</p>
              ))}
            </div>
          ) : null}
          <p className="mt-2 text-xs text-kos-text/70">
            Headlines link to original sources.
          </p>
          {liveNews.unavailable || liveNews.items.length === 0 ? (
            unavailableSources.length === 0 ? (
              <div
                className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-5 text-sm text-amber-200"
                data-testid="nfl-news-unavailable"
              >
                {liveNews.error ?? "Live NFL news is temporarily unavailable."}
              </div>
            ) : null
          ) : (
            <ul className="mt-4 space-y-3" data-testid="nfl-live-news-list">
              {liveNews.items.map((item) => (
                <li key={item.id}>
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-2xl border border-white/10 bg-kos-surface/40 p-4 transition hover:border-kos-gold/35"
                  >
                    <p className="text-xs text-kos-text/60">
                      <span>
                        Source: {item.sourceLabel}
                        {item.source === "rotowire-rss" ? " · player page" : ""}
                      </span>
                      {item.published
                        ? " · " + formatNewsTimestamp(item.published)
                        : ""}
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-kos-text">
                      {item.headline}
                    </h3>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {articles.length > 0 ? (
        <section className="mt-12" aria-label="Archived KosEdge desk briefs">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-kos-text/60">
            Archived KosEdge Desk Briefs (July–August 2026 Camp)
          </h2>
          <ul className="mt-4 space-y-4">
            {articles.map((article) => (
              <li key={article.slug}>
                <Link
                  href={article.href}
                  className="block rounded-2xl border border-white/10 bg-kos-surface/25 p-5 transition hover:border-kos-gold/35"
                >
                  <p className="text-xs text-kos-text/60">
                    {formatArticleAttribution(article.publishedAt)}
                  </p>
                  <h3 className="mt-1 text-lg font-semibold text-kos-text">
                    {article.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-kos-text/75">
                    {article.excerpt}
                  </p>
                  <p className="mt-3 text-xs font-semibold uppercase tracking-[0.12em] text-kos-gold">
                    Read archived brief →
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <footer className="mt-10 flex flex-wrap gap-4 text-sm">
        <Link
          href="/pro/nfl/club"
          className="text-kos-gold hover:text-kos-gold/90"
        >
          ← Back to Club Desk
        </Link>
        <Link href="/pro/desk" className="text-kos-text/70 hover:text-kos-gold">
          Multi-sport desk handicaps →
        </Link>
      </footer>
    </main>
  );
}
