import ProAppChrome from "@/components/pro/nav/ProAppChrome";
import ProDashboardHome from "@/components/pro/dashboard/ProDashboardHome";
import { auth } from "@/lib/auth";
import {
  PREFERENCES_UNAVAILABLE_MESSAGE,
  getPreferenceStore,
  isPreferenceStoreUnavailable,
} from "@/lib/preferences";
import type { UserPreferenceRecord } from "@/lib/preferences";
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
  let preferences: UserPreferenceRecord | null = null;
  let preferencesUnavailable: string | null = null;
  try {
    preferences = await getPreferenceStore().get(userId);
  } catch (err) {
    if (!isPreferenceStoreUnavailable(err)) throw err;
    preferencesUnavailable = PREFERENCES_UNAVAILABLE_MESSAGE;
  }
  const insights = listDashboardInsights(preferences?.sports ?? []);
  const boards = getAllSportBoardStatuses();

  return (
    <ProAppChrome>
      {preferencesUnavailable ? (
        <p
          role="alert"
          data-testid="preferences-unavailable"
          className="mx-auto mt-6 max-w-3xl rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100"
        >
          {preferencesUnavailable} Your saved sports are not shown right now;
          they have not been deleted.
        </p>
      ) : null}
      <ProDashboardHome
        preferences={preferences}
        insights={insights}
        boards={boards}
      />
    </ProAppChrome>
  );
}
