import RetentionShell from "@/components/retention/RetentionShell";
import WatchlistPanel from "@/components/retention/WatchlistPanel";
import AlertsPanel from "@/components/retention/AlertsPanel";
import PreferencesPanel from "@/components/retention/PreferencesPanel";
import ReportPanel from "@/components/retention/ReportPanel";
import RetentionDenied from "@/components/retention/RetentionDenied";
import { loadRetentionDesk } from "@/lib/retention/load-desk";

export const dynamic = "force-dynamic";

export default async function RetentionDeskPage() {
  const desk = await loadRetentionDesk();
  return (
    <RetentionShell current="/pro/retention">
      {!desk.ok ? (
        <RetentionDenied error={desk.error} />
      ) : (
        <div className="space-y-6">
          <WatchlistPanel
            initialItems={desk.watchlist}
            initialCatalog={desk.catalog}
          />
          <AlertsPanel initialRules={desk.rules} />
          <PreferencesPanel initialPrefs={desk.prefs} />
          <ReportPanel />
        </div>
      )}
    </RetentionShell>
  );
}
