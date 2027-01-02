import type { NflIntelResponse } from "@/lib/nfl-intel";
import {
  isNflSeasonComplete,
  NFL_PRODUCT_SEASON,
  resolveNflTruthLabel,
} from "@/lib/nfl-truth-label";
import NflTruthStateBadge from "@/components/pro/nfl/NflTruthStateBadge";

export function isPublicNflverseData(
  data: Pick<NflIntelResponse, "source_label">,
): boolean {
  return (
    data.source_label === "nflverse public rosters" ||
    data.source_label === "nflverse public injuries"
  );
}

export function publicNflversePeriod(
  data: NflIntelResponse,
  now: Date = new Date(),
): string | null {
  if (!isPublicNflverseData(data) || data.error) return null;
  const { season, week } = data;
  if (season == null || week == null) return null;
  const latestWeek = data.selection?.latest_available?.week;
  if (latestWeek != null && latestWeek !== week) return null;
  if (season !== NFL_PRODUCT_SEASON || isNflSeasonComplete(season, now)) {
    return null;
  }
  return "Public data · " + season + " Week " + week;
}

export function formatPublicSourceTime(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return null;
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

export function PublicNflverseBadge({ data }: { data: NflIntelResponse }) {
  const label = publicNflversePeriod(data);
  if (label) {
    return (
      <span
        className="inline-flex rounded-full border border-white/15 px-2 py-0.5 text-xs text-kos-text/80"
        data-testid="nfl-public-data-state"
      >
        {label}
      </span>
    );
  }
  const latest = data.selection?.latest_available;
  const truth = resolveNflTruthLabel({
    season: data.season,
    week: data.week,
    fallbackApplied: Boolean(data.selection?.fallback_applied),
    latestSeason: typeof latest?.season === "number" ? latest.season : null,
    latestWeek: typeof latest?.week === "number" ? latest.week : null,
  });
  return <NflTruthStateBadge state={truth.ui_state} />;
}

export function publicNflverseTimeText(data: NflIntelResponse): string {
  const sourceTime = formatPublicSourceTime(data.as_of);
  let text = sourceTime
    ? " · Source file updated " + sourceTime
    : " · Source file update time unavailable";
  if (data.source_label === "nflverse public rosters") {
    const injuryTime = formatPublicSourceTime(data.injury_as_of);
    text += injuryTime
      ? " · Injury file updated " + injuryTime
      : " · Injury file update time unavailable";
  }
  return text;
}

export function NflverseAttribution() {
  return (
    <p
      className="mt-1 text-xs text-kos-text/70"
      data-testid="nflverse-attribution"
    >
      <a
        href="https://github.com/nflverse/nflverse-data"
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2 hover:text-kos-gold"
      >
        Roster &amp; injury data: nflverse (CC-BY 4.0)
      </a>
    </p>
  );
}

/** Source and time labels for public fallback data on team pages. */
export default function NflPublicDataStamp({
  data,
}: {
  data: NflIntelResponse;
}) {
  if (!isPublicNflverseData(data)) return null;
  return (
    <div className="mb-2" data-testid="nfl-public-data-stamp">
      <div className="flex flex-wrap items-center gap-2 text-xs text-kos-text/60">
        <PublicNflverseBadge data={data} />
        <p>
          {data.source_label}
          {publicNflverseTimeText(data)}
        </p>
      </div>
      <NflverseAttribution />
      {data.injuries_error ? (
        <p className="mt-1 text-xs text-amber-200">{data.injuries_error}</p>
      ) : null}
    </div>
  );
}
