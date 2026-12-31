import { requireRetentionUser } from "./gate";
import { getRetentionRepository } from "./store";
import { syntheticCatalog } from "./synthetic-fixtures";
import type {
  RetentionAlertRule,
  RetentionWatchlistItem,
  UserRetentionPrefs,
} from "./types";

export type RetentionDeskData = {
  ok: true;
  userId: string;
  watchlist: RetentionWatchlistItem[];
  rules: RetentionAlertRule[];
  prefs: UserRetentionPrefs;
  catalog: ReturnType<typeof syntheticCatalog>;
};

export type RetentionDeskDenied = {
  ok: false;
  status: 401 | 403;
  error: string;
};

export async function loadRetentionDesk(): Promise<
  RetentionDeskData | RetentionDeskDenied
> {
  const gate = await requireRetentionUser();
  if (!gate.ok) {
    return { ok: false, status: gate.status, error: gate.error };
  }
  const repo = getRetentionRepository();
  const [watchlist, rules, prefs] = await Promise.all([
    repo.listWatchlist(gate.userId),
    repo.listAlertRules(gate.userId),
    repo.getPrefs(gate.userId),
  ]);
  return {
    ok: true,
    userId: gate.userId,
    watchlist,
    rules,
    prefs,
    catalog: syntheticCatalog(),
  };
}
