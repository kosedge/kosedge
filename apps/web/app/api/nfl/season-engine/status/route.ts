import { NextResponse } from "next/server";
import { gateEntitledOrInternalSecret } from "@/lib/auth/internal-secret";
import { fetchSeasonEngineStatus } from "@/lib/nfl-season-engine";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = await gateEntitledOrInternalSecret(req);
  if (denied) return denied;
  const status = await fetchSeasonEngineStatus();
  if (status.error) {
    return NextResponse.json(status, { status: 502 });
  }
  return NextResponse.json(status);
}
