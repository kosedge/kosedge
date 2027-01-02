import { NextResponse } from "next/server";
import {
  fetchNflPublicRosters,
  isSupportedNflPublicSeason,
} from "@/lib/nfl-public-intel";
import {
  isNflDirectoryTeamCode,
  normalizeTeamCode,
} from "@/lib/nfl-team-intel";
import { knownQueryParams } from "@/lib/public-feed-safety";

export const revalidate = 1800;

export async function GET(request: Request) {
  const searchParams = knownQueryParams(request, ["team", "season", "limit"]);
  if (!searchParams) {
    return NextResponse.json(
      { ok: false, error: "Unsupported query parameter." },
      { status: 400 },
    );
  }
  const requestedTeam = searchParams.get("team");
  if (requestedTeam !== null && !isNflDirectoryTeamCode(requestedTeam)) {
    return NextResponse.json(
      { ok: false, error: "Unknown NFL team code." },
      { status: 400 },
    );
  }
  const teamParam =
    requestedTeam !== null
      ? (normalizeTeamCode(requestedTeam) ?? undefined)
      : undefined;
  const requestedSeason = searchParams.get("season");
  // Keep invalid explicit seasons invalid so no default season is substituted.
  const season =
    requestedSeason === null
      ? undefined
      : /^[0-9]{4}$/.test(requestedSeason) &&
          isSupportedNflPublicSeason(Number(requestedSeason))
        ? Number(requestedSeason)
        : -1;
  const limitRaw = Number(searchParams.get("limit"));
  const limit =
    Number.isFinite(limitRaw) && limitRaw > 0
      ? Math.min(Math.trunc(limitRaw), 2500)
      : teamParam
        ? 100
        : 200;

  const data = await fetchNflPublicRosters({ season, team: teamParam });

  if (data.error || data.rows.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        source: data.source_label,
        asOf: data.as_of,
        season: data.season,
        week: data.week,
        team: data.team,
        count: 0,
        rows: [],
        error: data.error ?? "Live NFL roster data is temporarily unavailable.",
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "public, s-maxage=60",
        },
      },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      source: data.source_label,
      asOf: data.as_of,
      injuryAsOf: data.injury_as_of ?? null,
      ...(data.injuries_error ? { injuriesError: data.injuries_error } : {}),
      season: data.season,
      week: data.week,
      team: data.team,
      totalCount: data.count,
      count: Math.min(data.rows.length, limit),
      rows: data.rows.slice(0, limit),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=1800",
      },
    },
  );
}
