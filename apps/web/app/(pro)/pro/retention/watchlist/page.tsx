import RetentionShell from "@/components/retention/RetentionShell";
import WatchlistPanel from "@/components/retention/WatchlistPanel";
import RetentionDenied from "@/components/retention/RetentionDenied";
import { loadRetentionDesk } from "@/lib/retention/load-desk";

export const dynamic = "force-dynamic";

export default async function RetentionWatchlistPage() {
  const desk = await loadRetentionDesk();
  return (
    <RetentionShell current="/pro/retention/watchlist">
      {!desk.ok ? (
        <RetentionDenied error={desk.error} />
      ) : (
        <WatchlistPanel
          initialItems={desk.watchlist}
          initialCatalog={desk.catalog}
        />
      )}
    </RetentionShell>
  );
}
