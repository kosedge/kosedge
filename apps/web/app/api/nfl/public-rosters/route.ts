import { NextResponse } from "next/server";
import { fetchNflPublicRosters } from "@/lib/nfl-public-intel";

export const revalidate = 1800;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const teamParam = searchParams.get("team")?.trim().toUpperCase() || undefined;
  const seasonRaw = Number(searchParams.get("season"));
  const season =
    Number.isFinite(seasonRaw) && seasonRaw >= 2020 && seasonRaw <= 2026
      ? Math.trunc(seasonRaw)
      : undefined;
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
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        },
      },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      source: data.source_label,
      asOf: data.as_of,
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
        "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600",
      },
    },
  );
}
