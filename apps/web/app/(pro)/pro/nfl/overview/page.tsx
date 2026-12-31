import FootballSubscriberForecastUnavailable from "@/components/FootballSubscriberForecastUnavailable";
import { getSportDeskConfig } from "@/lib/pro-sport-desk";
import {
  buildSportOverviewSections,
  buildSportOverviewContent,
} from "@/lib/pro-sport-ia";
import OverviewSportShell from "@/components/pro/OverviewSportShell";
import { evaluateNflSubscriberForecastReleaseForRequest } from "@/lib/football-internal-qa";
import { loadOverviewSlateGames } from "@/lib/overview-slate-games";

export const dynamic = "force-dynamic";

export default async function NflOverviewPage() {
  // Option B: no served JSON artifact to hash. Stays closed with
  // observed_binding_unavailable even under a valid signed cert.
  if (!(await evaluateNflSubscriberForecastReleaseForRequest()).allowed) {
    return (
      <FootballSubscriberForecastUnavailable sport="nfl" title="NFL Overview" />
    );
  }
  const desk = getSportDeskConfig("nfl");
  const content = buildSportOverviewContent("nfl", "NFL");
  const slate = await loadOverviewSlateGames("nfl");
  // Weekly Slate section links (Camp / Previews) stay below; elevated slate is Edge Board.
  const sections = buildSportOverviewSections({
    sportKey: "nfl",
    base: "/pro/nfl",
    edgeBoardHref: "/edge-board/nfl",
    content,
  }).filter((section) => section.title !== "Weekly Slate");

  return (
    <OverviewSportShell
      sportKey="nfl"
      sportLabel="NFL"
      slate={slate}
      sections={sections}
      footerCards={desk.footerCards}
      toolsSubtitle="Season engine, previews, governance, and schedule tools."
    />
  );
}
