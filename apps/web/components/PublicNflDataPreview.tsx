import Link from "next/link";
import { fetchNflPublicRosters } from "@/lib/nfl-public-intel";
import {
  formatPublicSourceTime,
  NflverseAttribution,
} from "@/components/pro/NflPublicDataStamp";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Public sample from the same nflverse data served by /api/nfl/public-rosters. */
export default async function PublicNflDataPreview() {
  const data = await fetchNflPublicRosters().catch(() => null);

  if (!data || data.error || data.rows.length === 0) {
    return (
      <section
        id="nfl-public-data"
        className="mt-10 rounded-2xl border border-white/10 bg-black/30 p-6 text-gray-100"
      >
        <h2 className="text-2xl font-semibold">NFL rosters and injuries</h2>
        <p className="mt-3 text-sm text-amber-100">
          NFL roster and injury data is temporarily unavailable.
        </p>
      </section>
    );
  }

  const sampleTeam = data.rows.some((row) => row.team === "BUF")
    ? "BUF"
    : text(data.rows[0].team);
  const roster = data.rows.filter((row) => row.team === sampleTeam);
  const injuries = data.injuries_error
    ? []
    : data.rows.filter((row) => text(row.injury) || text(row.report_status));
  const rosterTime = formatPublicSourceTime(data.as_of);
  const injuryTime = formatPublicSourceTime(data.injury_as_of);

  return (
    <section
      id="nfl-public-data"
      aria-labelledby="nfl-public-data-title"
      className="mt-10 scroll-mt-6 rounded-2xl border border-white/10 bg-black/30 p-6 text-gray-100"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-kos-gold">
        Public data · {data.season}
        {data.week != null ? ` Week ${data.week}` : ""}
      </p>
      <h2 id="nfl-public-data-title" className="mt-2 text-2xl font-semibold">
        NFL rosters and injuries
      </h2>
      <div className="mt-6 grid gap-8 md:grid-cols-2">
        <div>
          <h3 className="font-semibold">
            {sampleTeam} active roster sample ({roster.length} active players)
          </h3>
          <p className="mt-1 text-xs text-gray-400">
            {rosterTime
              ? `Roster source file updated ${rosterTime}`
              : "Roster source file update time unavailable"}
          </p>
          <ul className="mt-3 divide-y divide-white/10 text-sm">
            {roster.slice(0, 5).map((row, i) => (
              <li
                key={text(row.player_id) || i}
                className="flex justify-between gap-3 py-2"
              >
                <span>{text(row.player_name)}</span>
                <span className="text-gray-400">{text(row.position)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="font-semibold">
            Injury report sample · active roster players
          </h3>
          <p className="mt-1 text-xs text-gray-400">
            {injuryTime
              ? `Injury file updated ${injuryTime}`
              : "Injury file update time unavailable"}
          </p>
          {data.injuries_error ? (
            <p className="mt-3 text-sm text-amber-100">{data.injuries_error}</p>
          ) : injuries.length > 0 ? (
            <ul className="mt-3 divide-y divide-white/10 text-sm">
              {injuries.slice(0, 5).map((row, i) => (
                <li key={text(row.player_id) || i} className="py-2">
                  <span className="font-medium">{text(row.player_name)}</span>{" "}
                  <span className="text-gray-400">{text(row.team)}</span>
                  <p className="text-gray-300">
                    {[text(row.report_status), text(row.injury)]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-gray-300">
              No injury details for active roster players are listed in the
              available file.
            </p>
          )}
        </div>
      </div>
      <div className="mt-5">
        <NflverseAttribution />
        <Link
          href="/pro/nfl/rosters"
          className="mt-3 inline-block text-sm text-kos-gold hover:underline"
        >
          Full team rosters in Pro →
        </Link>
      </div>
    </section>
  );
}
