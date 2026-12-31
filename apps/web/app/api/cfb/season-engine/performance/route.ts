import { NextResponse } from "next/server";
import { gateEntitledOrInternalSecret } from "@/lib/auth/internal-secret";
import {
  footballForecastJsonResponse,
  footballUncertifiedForecastHttpResponse,
} from "@/lib/football-internal-qa";
import { fetchCfbPerformance } from "@/lib/cfb-season-engine";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = await gateEntitledOrInternalSecret(req);
  if (denied) return denied;
  const uncertified = await footballUncertifiedForecastHttpResponse("cfb");
  if (uncertified) return uncertified;
  const url = new URL(req.url);
  const limitRaw = url.searchParams.get("limit");
  const limit = limitRaw ? Number(limitRaw) : 200;
  const engineVersion = url.searchParams.get("engine_version") ?? undefined;
  const summary = await fetchCfbPerformance({
    limit: Number.isFinite(limit) ? limit : 200,
    engineVersion: engineVersion || undefined,
  });
  if (summary.error) {
    return NextResponse.json(summary, { status: 502 });
  }
  return footballForecastJsonResponse(summary);
}
