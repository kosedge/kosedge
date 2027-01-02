import type {
  CreateAlertRuleInput,
  CreateWatchlistInput,
  RetentionAlertRule,
  RetentionWatchlistItem,
  UpdateAlertRuleInput,
  UpsertRetentionPrefsInput,
  UserRetentionPrefs,
} from "./types";

/**
 * Persistence boundary for retention. Implemented by the in-memory store
 * (tests / PREFERENCE_STORE=memory) and the Postgres store (prisma-store.ts).
 */
export interface RetentionRepository {
  readonly impl: "memory" | "db";

  listWatchlist(userId: string): Promise<RetentionWatchlistItem[]>;
  addWatchlist(
    userId: string,
    input: CreateWatchlistInput,
  ): Promise<RetentionWatchlistItem>;
  removeWatchlist(userId: string, id: string): Promise<RetentionWatchlistItem>;

  listAlertRules(userId: string): Promise<RetentionAlertRule[]>;
  addAlertRule(
    userId: string,
    input: CreateAlertRuleInput,
  ): Promise<RetentionAlertRule>;
  updateAlertRule(
    userId: string,
    id: string,
    input: UpdateAlertRuleInput,
  ): Promise<RetentionAlertRule>;
  removeAlertRule(userId: string, id: string): Promise<RetentionAlertRule>;

  getPrefs(userId: string): Promise<UserRetentionPrefs>;
  upsertPrefs(
    userId: string,
    input: UpsertRetentionPrefsInput,
  ): Promise<UserRetentionPrefs>;
}
