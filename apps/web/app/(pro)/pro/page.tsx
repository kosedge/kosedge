import ProAppChrome from "@/components/pro/nav/ProAppChrome";
import ProDashboardHome from "@/components/pro/dashboard/ProDashboardHome";
import { auth } from "@/lib/auth";
import { getPreferenceStore } from "@/lib/preferences";
import { getAllSportBoardStatuses } from "@/lib/pro/board-status";
import { listDashboardInsights } from "@/lib/pro/dashboard-insights";

export const dynamic = "force-dynamic";

/**
 * Permanent Pro home. CoS 2026-12-31: do not restore the NFL overview
 * redirect. NFL is a dashboard card (Coming Soon until CLEAR).
 */
export default async function ProPage() {
  const session = await auth();
  const userId = session?.user?.id ?? "pro-preview";
  const preferences = await getPreferenceStore().get(userId);
  const insights = listDashboardInsights(preferences?.sports ?? []);
  const boards = getAllSportBoardStatuses();

  return (
    <ProAppChrome>
      <ProDashboardHome
        preferences={preferences}
        insights={insights}
        boards={boards}
      />
    </ProAppChrome>
  );
}
