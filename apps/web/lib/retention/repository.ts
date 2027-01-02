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
 * Persistence boundary for retention. Production DB is not written from this
 * draft — tests and the Pro UI use the in-memory implementation.
 */
export interface RetentionRepository {
  readonly impl: "memory";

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
