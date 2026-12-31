import RetentionShell from "@/components/retention/RetentionShell";
import AlertsPanel from "@/components/retention/AlertsPanel";
import RetentionDenied from "@/components/retention/RetentionDenied";
import { loadRetentionDesk } from "@/lib/retention/load-desk";

export const dynamic = "force-dynamic";

export default async function RetentionAlertsPage() {
  const desk = await loadRetentionDesk();
  return (
    <RetentionShell current="/pro/retention/alerts">
      {!desk.ok ? (
        <RetentionDenied error={desk.error} />
      ) : (
        <AlertsPanel initialRules={desk.rules} />
      )}
    </RetentionShell>
  );
}
