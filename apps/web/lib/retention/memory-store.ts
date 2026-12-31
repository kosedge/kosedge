import { RetentionConflictError, RetentionNotFoundError } from "./errors";
import { defaultPrefsFor, validatePrefsPatch } from "./prefs";
import type { RetentionRepository } from "./repository";
import type {
  CreateAlertRuleInput,
  CreateWatchlistInput,
  RetentionAlertRule,
  RetentionWatchlistItem,
  UpdateAlertRuleInput,
  UpsertRetentionPrefsInput,
  UserRetentionPrefs,
} from "./types";

function nowIso(): string {
  return new Date().toISOString();
}

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function watchKey(item: {
  kind: string;
  sportKey: string;
  targetId: string;
}): string {
  return `${item.kind}:${item.sportKey}:${item.targetId}`;
}

/**
 * Process-local retention store. Never opens Postgres. Tests construct a
 * fresh instance; the app uses the singleton in store.ts.
 */
export class InMemoryRetentionStore implements RetentionRepository {
  readonly impl = "memory" as const;

  private watchlists = new Map<string, Map<string, RetentionWatchlistItem>>();
  private rules = new Map<string, Map<string, RetentionAlertRule>>();
  private prefs = new Map<string, UserRetentionPrefs>();

  private userWatch(userId: string): Map<string, RetentionWatchlistItem> {
    let bag = this.watchlists.get(userId);
    if (!bag) {
      bag = new Map();
      this.watchlists.set(userId, bag);
    }
    return bag;
  }

  private userRules(userId: string): Map<string, RetentionAlertRule> {
    let bag = this.rules.get(userId);
    if (!bag) {
      bag = new Map();
      this.rules.set(userId, bag);
    }
    return bag;
  }

  async listWatchlist(userId: string): Promise<RetentionWatchlistItem[]> {
    const items = [...this.userWatch(userId).values()].map(clone);
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return items;
  }

  async addWatchlist(
    userId: string,
    input: CreateWatchlistInput,
  ): Promise<RetentionWatchlistItem> {
    const bag = this.userWatch(userId);
    const key = watchKey(input);
    for (const item of bag.values()) {
      if (watchKey(item) === key) {
        throw new RetentionConflictError(
          "that team or game is already on the watchlist",
        );
      }
    }
    const ts = nowIso();
    const item: RetentionWatchlistItem = {
      id: newId("wl"),
      userId,
      kind: input.kind,
      sportKey: input.sportKey,
      targetId: input.targetId,
      label: input.label,
      createdAt: ts,
      updatedAt: ts,
    };
    bag.set(item.id, item);
    return clone(item);
  }

  async removeWatchlist(
    userId: string,
    id: string,
  ): Promise<RetentionWatchlistItem> {
    const bag = this.userWatch(userId);
    const existing = bag.get(id);
    if (!existing) {
      throw new RetentionNotFoundError("watchlist item not found");
    }
    bag.delete(id);
    return clone(existing);
  }

  async listAlertRules(userId: string): Promise<RetentionAlertRule[]> {
    const items = [...this.userRules(userId).values()].map(clone);
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return items;
  }

  async addAlertRule(
    userId: string,
    input: CreateAlertRuleInput,
  ): Promise<RetentionAlertRule> {
    const ts = nowIso();
    const rule: RetentionAlertRule = {
      id: newId("ar"),
      userId,
      kind: input.kind,
      enabled: input.enabled ?? true,
      sportKey: input.sportKey ?? null,
      targetId: input.targetId ?? null,
      threshold: input.kind === "LINE_MOVE" ? (input.threshold ?? 1) : null,
      leadMinutes:
        input.kind === "GAME_START" ? (input.leadMinutes ?? 60) : null,
      createdAt: ts,
      updatedAt: ts,
    };
    this.userRules(userId).set(rule.id, rule);
    return clone(rule);
  }

  async updateAlertRule(
    userId: string,
    id: string,
    input: UpdateAlertRuleInput,
  ): Promise<RetentionAlertRule> {
    const bag = this.userRules(userId);
    const existing = bag.get(id);
    if (!existing) {
      throw new RetentionNotFoundError("alert rule not found");
    }
    const next: RetentionAlertRule = {
      ...existing,
      enabled: input.enabled ?? existing.enabled,
      sportKey:
        input.sportKey === undefined ? existing.sportKey : input.sportKey,
      targetId:
        input.targetId === undefined ? existing.targetId : input.targetId,
      threshold:
        input.threshold === undefined ? existing.threshold : input.threshold,
      leadMinutes:
        input.leadMinutes === undefined
          ? existing.leadMinutes
          : input.leadMinutes,
      updatedAt: nowIso(),
    };
    bag.set(id, next);
    return clone(next);
  }

  async removeAlertRule(
    userId: string,
    id: string,
  ): Promise<RetentionAlertRule> {
    const bag = this.userRules(userId);
    const existing = bag.get(id);
    if (!existing) {
      throw new RetentionNotFoundError("alert rule not found");
    }
    bag.delete(id);
    return clone(existing);
  }

  async getPrefs(userId: string): Promise<UserRetentionPrefs> {
    const existing = this.prefs.get(userId);
    if (existing) return clone(existing);
    const created = defaultPrefsFor(userId);
    this.prefs.set(userId, created);
    return clone(created);
  }

  async upsertPrefs(
    userId: string,
    input: UpsertRetentionPrefsInput,
  ): Promise<UserRetentionPrefs> {
    const current = await this.getPrefs(userId);
    const patch = validatePrefsPatch(input);
    const next: UserRetentionPrefs = {
      ...current,
      ...patch,
      updatedAt: nowIso(),
    };
    this.prefs.set(userId, next);
    return clone(next);
  }
}
