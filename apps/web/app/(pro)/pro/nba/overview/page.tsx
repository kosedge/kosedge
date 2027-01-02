import { getSportDeskConfig } from "@/lib/pro-sport-desk";
import {
  buildSportOverviewSections,
  buildSportOverviewContent,
} from "@/lib/pro-sport-ia";
import OverviewSportShell from "@/components/pro/OverviewSportShell";
import WinterBasketballDesk from "@/components/pro/WinterBasketballDesk";
import { loadOverviewSlateGames } from "@/lib/overview-slate-games";
import { WINTER_BASKETBALL_DESKS } from "@/lib/winter-basketball-desk";

export default async function NbaOverviewPage() {
  const desk = getSportDeskConfig("nba");
  const content = buildSportOverviewContent("nba", "NBA");
  const slate = await loadOverviewSlateGames("nba");

  // Slate lives at top — drop the duplicate Weekly Slate link wall.
  const sections = buildSportOverviewSections({
    sportKey: "nba",
    base: "/pro/nba",
    edgeBoardHref: "/edge-board/nba",
    content,
  }).filter((section) => section.title !== "Weekly Slate");

  return (
    <OverviewSportShell
      sportKey="nba"
      sportLabel="NBA"
      slate={slate}
      sections={sections}
      footerCards={desk.footerCards}
      toolsSubtitle="Insights, educational calculator, and honest board shells — not live quotes without an as-of."
      extraBelowSections={
        <div className="mt-6">
          <WinterBasketballDesk desk={WINTER_BASKETBALL_DESKS.nba} />
        </div>
      }
    />
  );
}
