import { forbidden, redirect } from "next/navigation";
import { getStaffAccessState } from "@/lib/auth/staff";
import { assembleOpsSnapshot } from "@/lib/ops-dashboard/snapshot";
import { OpsDashboard } from "@/components/ops/OpsDashboard";

export const dynamic = "force-dynamic";

export default async function InternalOpsPage() {
  const access = await getStaffAccessState();
  if (access === "unauthenticated") {
    redirect("/auth/signin?callbackUrl=/internal/ops");
  }
  if (access !== "authorized") {
    forbidden();
  }

  const snapshot = await assembleOpsSnapshot();
  return <OpsDashboard snapshot={snapshot} />;
}
