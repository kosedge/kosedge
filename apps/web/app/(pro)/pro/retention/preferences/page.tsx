import RetentionShell from "@/components/retention/RetentionShell";
import PreferencesPanel from "@/components/retention/PreferencesPanel";
import RetentionDenied from "@/components/retention/RetentionDenied";
import { loadRetentionDesk } from "@/lib/retention/load-desk";

export const dynamic = "force-dynamic";

export default async function RetentionPreferencesPage() {
  const desk = await loadRetentionDesk();
  return (
    <RetentionShell current="/pro/retention/preferences">
      {!desk.ok ? (
        <RetentionDenied error={desk.error} />
      ) : (
        <PreferencesPanel initialPrefs={desk.prefs} />
      )}
    </RetentionShell>
  );
}
