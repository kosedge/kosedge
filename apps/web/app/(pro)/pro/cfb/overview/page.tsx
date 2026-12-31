import Link from "next/link";
import {
  CFB_CONFERENCE_FILTERS,
  cfbTeamDisplayName,
} from "@/lib/cfb-conferences";
import {
  getCfbConferencePreviews,
  getCfbTeamPreviews,
} from "@/lib/cfb-previews";
import { cfbKeiVersionStrip } from "@/lib/cfb-kei-artifacts";
import {
  cfbResearchVersionStrip,
  loadCfbPowerSot,
} from "@/lib/cfb-research-artifacts";
import { getSportDeskConfig } from "@/lib/pro-sport-desk";
import {
  buildSportOverviewSections,
  buildSportOverviewContent,
} from "@/lib/pro-sport-ia";
import OverviewSportShell from "@/components/pro/OverviewSportShell";
import FootballSubscriberForecastUnavailable from "@/components/FootballSubscriberForecastUnavailable";
import { loadOverviewSlateGames } from "@/lib/overview-slate-games";
import {
  isFootballPublicNumbersDisabled,
  withoutCfbEdgeBoardHrefs,
} from "@/lib/cfb-edge-board-public";
import FootballNumbersUnavailable from "@/components/FootballNumbersUnavailable";
import { evaluateCfbSubscriberForecastReleaseForRequest } from "@/lib/football-internal-qa";

export const dynamic = "force-dynamic";

const START_HERE = [
  {
    step: "1",
    href: "/edge-board/cfb",
    title: "Edge Board",
    body: "Current-week KEI vs trusted market. Completed games stay off the live board. Model is research. PASS default.",
  },
  {
    step: "2",
    href: "/pro/cfb/project-game",
    title: "Project Game",
    body: "Model + KEI when the game is on the slate. Drivers stay inspectable.",
  },
  {
    step: "3",
    href: "/pro/cfb/projections",
    title: "Projections",
    body: "Frozen N=10,000 expected wins. E[wins] ≠ power.",
  },
  {
    step: "4",
    href: "/pro/cfb/futures",
    title: "Futures",
    body: "Natty · CFP · conference titles from our paths. Not book prices.",
  },
  {
    step: "5",
    href: "/pro/cfb/teams",
    title: "Teams / Power",
    body: "136 FBS rows, conference filter, next opponent → Project Game.",
  },
  {
    step: "6",
    href: "/pro/cfb/slate?week=1",
    title: "Official slate",
    body: "Week 1 unplayed by default. Week 0 shows finals.",
  },
] as const;

export default async function CfbOverviewPage() {
  if (!(await evaluateCfbSubscriberForecastReleaseForRequest()).allowed) {
    return (
      <FootballSubscriberForecastUnavailable sport="cfb" title="CFB Overview" />
    );
  }
  const desk = getSportDeskConfig("cfb");
  const content = buildSportOverviewContent("cfb", "CFB");
  const slate = await loadOverviewSlateGames("cfb");
  const power = loadCfbPowerSot();
  const version = cfbResearchVersionStrip();
  const teamPreviews = getCfbTeamPreviews();
  const confPreviews = getCfbConferencePreviews();
  const top = (power.teams ?? []).slice(0, 6);
  const p4Filters = CFB_CONFERENCE_FILTERS.filter((f) =>
    ["p4", "sec", "big-ten", "acc", "big-12", "independent"].includes(f.key),
  );

  const sections = buildSportOverviewSections({
    sportKey: "cfb",
    base: "/pro/cfb",
    edgeBoardHref: "/edge-board/cfb",
    content,
  }).filter((section) => {
    if (section.title === "Weekly Slate") return false;
    if (section.title.toLowerCase().includes("props")) return false;
    return true;
  });

  return (
    <OverviewSportShell
      sportKey="cfb"
      sportLabel="CFB"
      slate={slate}
      sections={sections}
      footerCards={desk.footerCards}
      toolsSubtitle="Project Game, projections, futures, and CFB research desks."
      extraBelowSections={
        <>
          <section className="mt-6 rounded-2xl border border-kos-gold/25 bg-black/35 p-5 sm:p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-kos-gold">
              Desk path
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-kos-text">
              Start here
            </h2>
            <p className="mt-1 text-xs text-kos-text/55">
              Engine {version.engine_version} · N={version.n_sims} · as_of{" "}
              {version.as_of} · KEI {cfbKeiVersionStrip().kei_version}
            </p>
            <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {withoutCfbEdgeBoardHrefs(START_HERE).map((item) => (
                <li key={item.step}>
                  <Link
                    href={item.href}
                    className="flex min-h-11 h-full flex-col rounded-xl border border-white/10 bg-black/40 px-4 py-4 transition hover:border-kos-gold/40 hover:bg-black/55"
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-kos-gold">
                      {item.step}
                    </span>
                    <h3 className="mt-1 text-sm font-semibold text-kos-text">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-kos-text/65">
                      {item.body}
                    </p>
                  </Link>
                </li>
              ))}
            </ol>
          </section>

          <section className="mt-6 grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-black/30 p-5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="text-lg font-semibold text-kos-text">
                  Power snapshot
                </h2>
                <Link
                  href="/pro/cfb/teams"
                  className="text-xs font-semibold text-kos-gold hover:underline"
                >
                  Full 136 →
                </Link>
              </div>
              <p className="mt-1 text-xs text-kos-text/55">
                Top of board is Power-4 / Notre Dame — not inverted G5-over-P4.
              </p>
              {isFootballPublicNumbersDisabled("cfb") ? (
                <div className="mt-3">
                  <FootballNumbersUnavailable
                    sport="cfb"
                    compact
                    title="CFB Power snapshot"
                  />
                </div>
              ) : (
                <ol className="mt-3 space-y-2">
                  {top.map((row) => (
                    <li
                      key={row.team}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <Link
                        href={`/pro/cfb/teams/${row.team.toLowerCase()}`}
                        className="font-medium text-kos-text hover:text-kos-gold"
                      >
                        <span className="mr-2 text-kos-text/40">
                          {row.rank}
                        </span>
                        {cfbTeamDisplayName(row.team)}
                      </Link>
                      <span className="tabular-nums text-xs text-kos-text/60">
                        {row.power_index?.toFixed(3)} · {row.conference}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/30 p-5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="text-lg font-semibold text-kos-text">
                  Previews
                </h2>
                <Link
                  href="/pro/cfb/previews"
                  className="text-xs font-semibold text-kos-gold hover:underline"
                >
                  All team previews →
                </Link>
              </div>
              <p className="mt-1 text-xs text-kos-text/55">
                KosEdge + date only. Research language. {teamPreviews.length}{" "}
                team · {confPreviews.length} conference.
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {teamPreviews.map((p) => (
                  <li key={p.slug}>
                    <Link
                      href={`/pro/cfb/previews/${p.slug}`}
                      className="block min-h-11 rounded-lg border border-white/10 px-3 py-2 text-sm text-kos-text hover:border-kos-gold/35"
                    >
                      {cfbTeamDisplayName(p.team)}
                      <span className="ml-2 text-xs text-kos-text/45">
                        {p.conference}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="mt-6 rounded-2xl border border-white/10 bg-black/30 p-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2 className="text-lg font-semibold text-kos-text">
                Conference filter
              </h2>
              <Link
                href="/pro/cfb/conferences"
                className="text-xs font-semibold text-kos-gold hover:underline"
              >
                Conference previews →
              </Link>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {p4Filters.map((f) => (
                <Link
                  key={f.key}
                  href={f.href}
                  className="min-h-11 inline-flex items-center rounded-lg border border-white/12 px-3 text-xs font-semibold text-kos-text/80 hover:border-kos-gold/40"
                >
                  {f.label}
                </Link>
              ))}
              <Link
                href="/pro/cfb/conferences/aac"
                className="min-h-11 inline-flex items-center rounded-lg border border-white/12 px-3 text-xs font-semibold text-kos-text/80 hover:border-kos-gold/40"
              >
                AAC
              </Link>
              <Link
                href="/pro/cfb/conferences/mountain-west"
                className="min-h-11 inline-flex items-center rounded-lg border border-white/12 px-3 text-xs font-semibold text-kos-text/80 hover:border-kos-gold/40"
              >
                Mountain West
              </Link>
            </div>
          </section>
        </>
      }
    />
  );
}
