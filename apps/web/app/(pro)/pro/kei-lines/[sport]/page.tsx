import Link from "next/link";
import { redirect } from "next/navigation";
import SportProShell from "@/components/pro/SportProShell";
import { getKeiCode, getKeiProductLabel } from "@/lib/kei-brand";
import { resolveSportKey, sportDisplayLabel } from "@/lib/sports";
import { getKeiLines } from "@/lib/kei-lines";
import { sportIsMarketsOnlyEdgeBoard } from "@/lib/edge-board-kei-availability";
import { isFootballPublicNumbersDisabled } from "@/lib/cfb-edge-board-public";
import FootballNumbersUnavailable from "@/components/FootballNumbersUnavailable";
import { KeiLinesTable } from "./KeiLinesTable";
import { NcaamKeiLinesClient } from "./NcaamKeiLinesClient";

export const dynamic = "force-dynamic";

export default async function KeiLinesSportPage({
  params,
}: {
  params: Promise<{ sport: string }>;
}) {
  const resolved = await params;
  const sportKey = resolveSportKey(resolved?.sport);
  // NFL live KEI board is fair-lines — never land paying subscribers on the
  // pipeline-export stub that reads missing kei_lines_nfl.json.
  if (sportKey === "nfl") redirect("/pro/nfl/fair-lines");
  if (sportKey === "nba") redirect("/pro/nba/fair-lines");
  if (sportKey === "nhl") redirect("/pro/nhl/fair-lines");
  if (sportKey === "mlb") redirect("/pro/mlb/fair-lines");
  if (sportKey === "wnba") redirect("/pro/wnba/fair-lines");
  if (isFootballPublicNumbersDisabled(sportKey)) {
    const sportName = sportDisplayLabel(sportKey);
    return (
      <SportProShell
        sport={sportKey}
        pageTitle={`${sportName} — Coming soon`}
        pageSubtitle="Coming soon"
      >
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          <FootballNumbersUnavailable
            sport={sportKey}
            title={`${sportName} KEI Lines`}
          />
        </main>
      </SportProShell>
    );
  }
  const sportName = sportDisplayLabel(sportKey);
  const keiCode = getKeiCode(sportKey);
  const games = getKeiLines(sportKey);
  const isNcaam = sportKey === "ncaam";

  return (
    <SportProShell
      sport={sportKey}
      pageTitle={`${sportName} — ${keiCode} Lines`}
      pageSubtitle={`${getKeiProductLabel(sportKey)}. ${
        sportIsMarketsOnlyEdgeBoard(sportKey)
          ? "No KEI handicap on this sport yet — this table stays empty (no invented lines). Use Edge Board for sportsbook Open/Best."
          : isNcaam
            ? "Projected spread and over/under by game date. Use the dropdown to pick a day."
            : "Projected spread and over/under for each game."
      } Research baselines — not picks.`}
      actions={
        <Link
          href="/pro/kei-lines"
          className="min-h-11 inline-flex items-center rounded-xl border border-kos-border bg-kos-surface/40 px-4 py-2 text-sm hover:border-kos-gold/40"
        >
          All sports
        </Link>
      }
    >
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {isNcaam ? (
          <NcaamKeiLinesClient games={games} sportName={sportName} />
        ) : (
          <KeiLinesTable
            games={games}
            sportName={sportName}
            marketsOnly={sportIsMarketsOnlyEdgeBoard(sportKey)}
          />
        )}
      </main>
    </SportProShell>
  );
}
