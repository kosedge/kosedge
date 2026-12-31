import { getSportDeskConfig } from "@/lib/pro-sport-desk";
import {
  buildSportOverviewSections,
  buildSportOverviewContent,
} from "@/lib/pro-sport-ia";
import OverviewSportShell from "@/components/pro/OverviewSportShell";
import WinterBasketballDesk from "@/components/pro/WinterBasketballDesk";
import { loadOverviewSlateGames } from "@/lib/overview-slate-games";
import { WINTER_BASKETBALL_DESKS } from "@/lib/winter-basketball-desk";

export default async function NcaamOverviewPage() {
  const desk = getSportDeskConfig("ncaam");
  const content = buildSportOverviewContent("ncaam", "CBB");
  const slate = await loadOverviewSlateGames("ncaam");

  const sections = buildSportOverviewSections({
    sportKey: "ncaam",
    base: "/pro/ncaam",
    edgeBoardHref: "/edge-board/ncaam",
    content,
  }).filter((section) => {
    if (section.title === "Weekly Slate") return false;
    if (section.title.toLowerCase().includes("props")) return false;
    return true;
  });

  return (
    <OverviewSportShell
      sportKey="ncaam"
      sportLabel="CBB"
      slate={slate}
      sections={sections}
      footerCards={desk.footerCards}
      toolsSubtitle="Insights, educational calculator, and honest board shells — not live quotes without an as-of."
      extraBelowSections={
        <div className="mt-6">
          <WinterBasketballDesk desk={WINTER_BASKETBALL_DESKS.ncaam} />
        </div>
      }
    />
  );
}
