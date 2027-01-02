import { NextResponse } from "next/server";
import { getProAccessState } from "@/lib/auth/pro";
import { footballUncertifiedForecastHttpResponse } from "@/lib/football-internal-qa";
import {
  fairLinesNotConnectedMessage,
  honestEmptyFairLinesBoard,
} from "@/lib/fair-lines-api-board";
import {
  pageDataCacheHeaders,
  pageDataPrivateJsonResponse,
} from "@/lib/page-data-cache";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Page-data for /pro/cfb/fair-lines.
 * Model-service has no /cfb/fair-lines (404). Return NFL-shaped honest empty JSON —
 * never invent KEI / book prices / as-of clocks.
 */
export async function GET() {
  const access = await getProAccessState();
  if (access !== "authorized") {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: pageDataCacheHeaders({ cacheable: false }) },
    );
  }

  const uncertified = await footballUncertifiedForecastHttpResponse("cfb");
  if (uncertified) return uncertified;

  return pageDataPrivateJsonResponse(
    honestEmptyFairLinesBoard({
      sport: "cfb",
      slateStatus: "not_connected",
      message: fairLinesNotConnectedMessage("CFB"),
    }),
  );
}
