import { NextResponse } from "next/server";
import { getProAccessState } from "@/lib/auth/pro";
import {
  footballLineCurveJsonResponse,
  footballUncertifiedLineCurveOptimizeResponse,
} from "@/lib/football-internal-qa";
import { optimizeTwoLegLineCurve } from "@/lib/line-curve/service";
import { closed } from "@/lib/line-curve/guardrails";
import { jointProbabilityCaption } from "@/lib/line-curve/joint-presentation";
import {
  correlationMeta,
  independentJointModel,
} from "@/lib/line-curve/joint-optimizer";
import type { QuotedParlayPrice, TwoLegInput } from "@/lib/line-curve/types";
import { pageDataCacheHeaders } from "@/lib/page-data-cache";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  const access = await getProAccessState();
  if (access !== "authorized") {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: pageDataCacheHeaders({ cacheable: false }) },
    );
  }
  let body: {
    fixture?: string;
    book?: string;
    sport?: string;
    legA?: TwoLegInput;
    legB?: TwoLegInput;
    quotedParlays?: QuotedParlayPrice[];
  } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const uncertified = await footballUncertifiedLineCurveOptimizeResponse(body);
  if (uncertified) return uncertified;

  const independence = correlationMeta(independentJointModel());
  const sport =
    body.sport ??
    body.legA?.snapshot?.sport ??
    body.legA?.model?.sport ??
    body.legB?.snapshot?.sport ??
    body.legB?.model?.sport;

  if (body.fixture) {
    return footballLineCurveJsonResponse(sport, {
      researchOnly: true,
      independenceCaption: jointProbabilityCaption(independence),
      result: closed(
        "unavailable_alt_market",
        "Research fixtures are test-only and are not served on this route.",
      ),
    });
  }

  if (!body.legA || !body.legB || !body.book) {
    return footballLineCurveJsonResponse(sport, {
      researchOnly: true,
      independenceCaption: jointProbabilityCaption(independence),
      result: closed(
        "missing_odds",
        "Two-leg optimizer requires injected legA/legB snapshots bound to model runs. No fixture, no interpolation, no live Odds API fetch.",
      ),
    });
  }

  const result = optimizeTwoLegLineCurve(body.legA, body.legB, body.book, {
    quotedParlays: body.quotedParlays,
  });
  return footballLineCurveJsonResponse(sport, {
    researchOnly: true,
    independenceCaption: result.ok
      ? jointProbabilityCaption(result.correlation)
      : jointProbabilityCaption(independence),
    result,
  });
}
