import { NextResponse } from "next/server";
import { getStaffAccessState } from "@/lib/auth/staff";
import { assembleOpsSnapshot } from "@/lib/ops-dashboard/snapshot";
import { INTERNAL_OPS_HEADERS } from "@/lib/ops-dashboard/headers";

export const dynamic = "force-dynamic";

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: INTERNAL_OPS_HEADERS });
}

export async function GET() {
  const access = await getStaffAccessState();
  if (access === "unauthenticated") {
    return json({ error: "Unauthorized" }, 401);
  }
  if (access !== "authorized") {
    return json({ error: "Forbidden" }, 403);
  }

  const snapshot = await assembleOpsSnapshot();
  return json(snapshot, 200);
}
