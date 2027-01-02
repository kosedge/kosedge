import { NextResponse } from "next/server";
import {
  fetchLiveNflNews,
  isNflLiveNewsWireEnabled,
} from "@/lib/nfl-espn-news";
import { knownQueryParams } from "@/lib/public-feed-safety";

export const revalidate = 900;

export async function GET(request: Request) {
  if (!isNflLiveNewsWireEnabled()) {
    return NextResponse.json(
      {
        ok: false,
        asOf: null,
        sources: [],
        count: 0,
        items: [],
        error: "Live NFL news is temporarily unavailable.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  const searchParams = knownQueryParams(request, ["limit"]);
  if (!searchParams) {
    return NextResponse.json(
      { ok: false, error: "Unsupported query parameter." },
      { status: 400 },
    );
  }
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
          "Cache-Control": "public, s-maxage=60",
        },
      },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      asOf: result.asOf,
      sources: result.sources,
      unavailableSources: result.unavailableSources ?? [],
      count: result.items.length,
      items: result.items.map(
        ({ id, headline, href, published, source, sourceLabel }) => ({
          id,
          headline,
          href,
          published,
          source,
          sourceLabel,
        }),
      ),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=900",
      },
    },
  );
}
