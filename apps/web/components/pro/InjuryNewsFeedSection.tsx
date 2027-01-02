import Link from "next/link";
import type { InjuryNewsItem } from "@/lib/nfl-injury-news";
import {
  formatInjuryTime,
  type NflInjuryUpdatesResult,
} from "@/lib/nfl-injury-updates";
import { safeHttpUrl } from "@/lib/public-feed-safety";

export default function InjuryNewsFeedSection({
  sportLabel,
  items = [],
  sourceSummary,
  emptyHint,
  campHref,
  updates,
}: {
  sportLabel: string;
  items?: InjuryNewsItem[];
  sourceSummary?: string;
  emptyHint?: string;
  campHref?: string;
  updates?: NflInjuryUpdatesResult;
}) {
  if (updates) {
    const sourceUrl = safeHttpUrl("https://github.com/nflverse/nflverse-data");
    const licenseUrl = safeHttpUrl(
      "https://creativecommons.org/licenses/by/4.0/",
    );
    return (
      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
        <div className="rounded-2xl border border-amber-400/25 bg-amber-400/5 p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-100/80">
                Injuries & News
              </p>
              <h2 className="mt-1 text-lg font-semibold text-kos-text">
                NFL injury updates{updates.team ? ` · ${updates.team}` : ""}
              </h2>
              <p className="mt-1 max-w-3xl text-sm text-kos-text/70">
                KosEdge summaries of the {updates.season} injury reports from
                the latest two weeks. As of{" "}
                {updates.error
                  ? "time unavailable"
                  : formatInjuryTime(updates.asOf)}
                {updates.asOf && !updates.error ? " (source file updated)" : ""}
                .
              </p>
            </div>
            {campHref ? (
              <Link
                href={campHref}
                className="rounded-xl border border-kos-gold/30 bg-kos-gold/10 px-4 py-2 text-sm text-kos-gold hover:border-kos-gold/50"
              >
                {sportLabel === "NFL" ? "Club Desk" : "Sport overview"}
              </Link>
            ) : null}
          </div>
          {updates.error ? (
            <p className="mt-4 text-sm text-kos-text/65">
              NFL injury updates are temporarily unavailable.
            </p>
          ) : updates.items.length === 0 ? (
            <p className="mt-4 text-sm text-kos-text/65">
              No injury reports found for the latest weeks
              {updates.team ? ` for ${updates.team}` : ""}.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {updates.items.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-white/10 bg-black/25 p-3"
                >
                  <p className="text-[11px] uppercase tracking-wide text-kos-text/50">
                    Week {item.week} · Report updated:{" "}
                    {item.reportedAt ? (
                      <time dateTime={item.reportedAt}>
                        {item.reportedAtLabel}
                      </time>
                    ) : (
                      "time unavailable"
                    )}
                  </p>
                  <p className="mt-1 font-medium text-kos-text">{item.text}</p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-kos-text/70">
            {sourceUrl ? (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-kos-gold"
              >
                Injury data: nflverse (CC-BY 4.0)
              </a>
            ) : (
              "Injury data: nflverse (CC-BY 4.0)"
            )}
            {licenseUrl ? (
              <>
                {" · "}
                <a
                  href={licenseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 hover:text-kos-gold"
                >
                  License
                </a>
                {" · "}
              </>
            ) : (
              " · "
            )}
            Summaries adapted by KosEdge.
          </p>
        </div>
      </section>
    );
  }
  const enabled = process.env.NFL_THIRD_PARTY_INJURY_NEWS_ENABLED === "true";
  const visibleItems = enabled ? items : [];
  return (
    <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <div className="rounded-2xl border border-amber-400/25 bg-amber-400/5 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-100/80">
              Injuries & News
            </p>
            <h2 className="mt-1 text-lg font-semibold text-kos-text">
              Availability headlines
            </h2>
            {enabled && sourceSummary ? (
              <p className="mt-1 max-w-3xl text-sm text-kos-text/70">
                {sourceSummary}
              </p>
            ) : null}
          </div>
          {campHref ? (
            <Link
              href={campHref}
              className="rounded-xl border border-kos-gold/30 bg-kos-gold/10 px-4 py-2 text-sm text-kos-gold hover:border-kos-gold/50"
            >
              {sportLabel === "NFL" ? "Club Desk" : "Sport overview"}
            </Link>
          ) : null}
        </div>
        {visibleItems.length === 0 ? (
          <p className="mt-4 text-sm text-kos-text/65">
            {enabled && emptyHint
              ? emptyHint
              : `${sportLabel} injury news is currently unavailable.`}
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {visibleItems.map((item) => (
              <li key={item.id}>
                <a
                  href={safeHttpUrl(item.href) ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-xl border border-white/10 bg-black/25 p-3 transition hover:border-kos-gold/35"
                >
                  <p className="text-[11px] uppercase tracking-wide text-kos-text/50">
                    Source: {item.sourceLabel}
                    {item.published
                      ? ` · ${formatInjuryTime(item.published)}`
                      : ""}
                  </p>
                  <p className="mt-1 font-medium text-kos-text">
                    {item.headline}
                  </p>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
