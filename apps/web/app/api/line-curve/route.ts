import { NextResponse } from "next/server";
import { getProAccessState } from "@/lib/auth/pro";
import {
  footballLineCurveJsonResponse,
  footballUncertifiedLineCurveHttpResponse,
  footballUncertifiedLineCurvePostResponse,
} from "@/lib/football-internal-qa";
import { getLineCurve } from "@/lib/line-curve/service";
import { closed } from "@/lib/line-curve/guardrails";
import type {
  LineCurveSport,
  ModelMarginInput,
  OddsAltSnapshot,
} from "@/lib/line-curve/types";
import { pageDataCacheHeaders } from "@/lib/page-data-cache";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

function unauthorized() {
  return NextResponse.json(
    { error: "Unauthorized" },
    { status: 401, headers: pageDataCacheHeaders({ cacheable: false }) },
  );
}

export async function GET(req: Request) {
  const access = await getProAccessState();
  if (access !== "authorized") return unauthorized();

  const url = new URL(req.url);
  const uncertified = await footballUncertifiedLineCurveHttpResponse(
    url.searchParams.get("sport"),
  );
  if (uncertified) return uncertified;
  const sport = url.searchParams.get("sport");
  if (url.searchParams.get("fixture")) {
    return footballLineCurveJsonResponse(sport, {
      researchOnly: true,
      curve: closed(
        "unavailable_alt_market",
        "Research fixtures are test-only and are not served on this route.",
      ),
    });
  }

  // GET cannot carry a model bind or snapshot. Never live-fetch Odds API.
  return footballLineCurveJsonResponse(sport, {
    researchOnly: true,
    curve: closed(
      "missing_model_run",
      "No injected alternate-spread snapshot bound to a model run. POST snapshot + model to price; do not invent a curve.",
    ),
  });
}

export async function POST(req: Request) {
  const access = await getProAccessState();
  if (access !== "authorized") return unauthorized();

  let body: {
    eventId?: string;
    side?: string;
    book?: string;
    sport?: LineCurveSport;
    snapshot?: OddsAltSnapshot;
    model?: ModelMarginInput;
    fixture?: string;
  } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const uncertified = await footballUncertifiedLineCurvePostResponse(body);
  if (uncertified) return uncertified;

  const sport = body.sport ?? body.snapshot?.sport ?? body.model?.sport;
  if (body.fixture) {
    return footballLineCurveJsonResponse(sport, {
      researchOnly: true,
      curve: closed(
        "unavailable_alt_market",
        "Research fixtures are test-only and are not served on this route.",
      ),
    });
  }

  if (!body.eventId || !body.side || !body.book || !body.model) {
    return footballLineCurveJsonResponse(sport, {
      researchOnly: true,
      curve: closed(
        "missing_model_run",
        "eventId, side, book, and a bound model run are required. Live Odds API fetch is not available on this route.",
      ),
    });
  }

  if (!body.snapshot) {
    return footballLineCurveJsonResponse(sport, {
      researchOnly: true,
      curve: closed(
        "missing_snapshot",
        "An injected alternate-spread snapshot is required. This route does not live-fetch Odds API alternate_spreads.",
      ),
    });
  }

  const curve = await getLineCurve(body.eventId, body.side, body.book, {
    snapshot: body.snapshot,
    model: body.model,
  });
  return footballLineCurveJsonResponse(sport, { researchOnly: true, curve });
}
