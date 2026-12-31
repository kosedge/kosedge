import { NextResponse } from "next/server";
import { gateEntitledOrInternalSecret } from "@/lib/auth/internal-secret";
import {
  footballForecastJsonResponse,
  footballUncertifiedForecastHttpResponse,
} from "@/lib/football-internal-qa";
import { fetchSeasonEngineStatus } from "@/lib/nfl-season-engine";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = await gateEntitledOrInternalSecret(req);
  if (denied) return denied;
  const uncertified = await footballUncertifiedForecastHttpResponse("nfl");
  if (uncertified) return uncertified;
  const status = await fetchSeasonEngineStatus();
  if (status.error) {
    return NextResponse.json(status, { status: 502 });
  }
  return footballForecastJsonResponse(status);
}
