import { NextResponse } from "next/server";
import { fetchLiveNflNews } from "@/lib/nfl-espn-news";

export const revalidate = 900;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limitRaw = Number(searchParams.get("limit"));
  const limit =
    Number.isFinite(limitRaw) && limitRaw > 0
      ? Math.min(Math.trunc(limitRaw), 50)
      : 20;

  const result = await fetchLiveNflNews(limit);

  if (result.unavailable || result.items.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        asOf: null,
        sources: [],
        count: 0,
        items: [],
        error: result.error ?? "Live NFL news is temporarily unavailable.",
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
      asOf: result.asOf,
      sources: result.sources,
      count: result.items.length,
      items: result.items,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800",
      },
    },
  );
}
