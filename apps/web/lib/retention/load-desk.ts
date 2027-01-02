import { requireRetentionUser } from "./gate";
import { getRetentionRepository } from "./store";
import {
  RETENTION_UNAVAILABLE_MESSAGE,
  isRetentionStoreUnavailable,
} from "./prisma-store";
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
  status: 401 | 403 | 503;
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
  let watchlist: RetentionWatchlistItem[];
  let rules: RetentionAlertRule[];
  let prefs: UserRetentionPrefs;
  try {
    [watchlist, rules, prefs] = await Promise.all([
      repo.listWatchlist(gate.userId),
      repo.listAlertRules(gate.userId),
      repo.getPrefs(gate.userId),
    ]);
  } catch (err) {
    if (isRetentionStoreUnavailable(err)) {
      return { ok: false, status: 503, error: RETENTION_UNAVAILABLE_MESSAGE };
    }
    throw err;
  }
  return {
    ok: true,
    userId: gate.userId,
    watchlist,
    rules,
    prefs,
    catalog: syntheticCatalog(),
  };
}
