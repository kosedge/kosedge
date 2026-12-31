import { NextResponse } from "next/server";
import { gateEntitledOrInternalSecret } from "@/lib/auth/internal-secret";
import { footballUncertifiedForecastHttpResponse } from "@/lib/football-internal-qa";
import { fetchCfbSeasonEngineStatus } from "@/lib/cfb-season-engine";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = await gateEntitledOrInternalSecret(req);
  if (denied) return denied;
  const uncertified = await footballUncertifiedForecastHttpResponse("cfb");
  if (uncertified) return uncertified;
  const url = new URL(req.url);
  const status = await fetchCfbSeasonEngineStatus({
    season: Number(url.searchParams.get("season") ?? 2026),
    asOfWeek: Number(url.searchParams.get("as_of_week") ?? 1),
    demo: url.searchParams.has("demo")
      ? url.searchParams.get("demo") === "true"
      : true,
  });
  if (status.error && !status.engine_version) {
    return NextResponse.json(
      {
        ...status,
        used_in_spread: false,
        error: status.error.startsWith("model unreachable")
          ? status.error
          : `model unreachable: ${status.error}`,
      },
      { status: 200 },
    );
  }
  return NextResponse.json({ ...status, used_in_spread: false });
}
