import { prisma } from "@/lib/db";
import type { SportKey } from "@/lib/sports";
import { NON_ACCOUNT_USER_IDS } from "@/lib/preferences/backend";
import {
  RetentionConflictError,
  RetentionNotFoundError,
} from "./errors";
import { defaultPrefsFor, validatePrefsPatch } from "./prefs";
import type { RetentionRepository } from "./repository";
import type {
  CreateAlertRuleInput,
  CreateWatchlistInput,
  RetentionAlertKind,
  RetentionAlertRule,
  RetentionDigestDay,
  RetentionWatchlistItem,
  RetentionWatchlistKind,
  UpdateAlertRuleInput,
  UpsertRetentionPrefsInput,
  UserRetentionPrefs,
} from "./types";

export const RETENTION_UNAVAILABLE_MESSAGE =
  "Your watchlist and alert settings are temporarily unavailable because the account database could not be reached. Nothing was changed. Please try again in a few minutes.";

export class RetentionStoreUnavailableError extends Error {
  readonly status = 503 as const;
  readonly code = "RETENTION_UNAVAILABLE" as const;
  constructor(message = RETENTION_UNAVAILABLE_MESSAGE) {
    super(message);
    this.name = "RetentionStoreUnavailableError";
  }
}

export function isRetentionStoreUnavailable(err: unknown): boolean {
  return (
    err instanceof RetentionStoreUnavailableError ||
    (typeof err === "object" &&
      err !== null &&
      (err as { name?: string }).name === "RetentionStoreUnavailableError")
  );
}

function prismaCode(err: unknown): string {
  return typeof err === "object" && err !== null && "code" in err
    ? String((err as { code?: unknown }).code ?? "")
    : "";
}

function fail(op: string, err: unknown): never {
  if (
    err instanceof RetentionConflictError ||
    err instanceof RetentionNotFoundError ||
    err instanceof RetentionStoreUnavailableError
  ) {
    throw err;
  }
  const name = err instanceof Error ? err.name : typeof err;
  console.error(`[retention] db ${op} failed (${name} ${prismaCode(err)})`);
  throw new RetentionStoreUnavailableError();
}

function requireAccount(userId: string): void {
  if (!userId || NON_ACCOUNT_USER_IDS.has(userId)) {
    throw new RetentionStoreUnavailableError(
      "Watchlists and alerts can only be saved for a signed-in account.",
    );
  }
}

const iso = (d: Date) => d.toISOString();

type WatchRow = {
  id: string;
  userId: string;
  kind: RetentionWatchlistKind;
  sportKey: string;
  targetId: string;
  label: string;
  createdAt: Date;
  updatedAt: Date;
};
type RuleRow = {
  id: string;
  userId: string;
  kind: RetentionAlertKind;
  enabled: boolean;
  sportKey: string | null;
  targetId: string | null;
  threshold: number | null;
  leadMinutes: number | null;
  createdAt: Date;
  updatedAt: Date;
};
type PrefsRow = {
  id: string;
  userId: string;
  timezone: string;
  weeklyDigestDay: string;
  weeklyDigestHour: number;
  alertLineMoves: boolean;
  alertGameStarts: boolean;
  alertNewInsights: boolean;
  defaultSportKey: string;
  createdAt: Date;
  updatedAt: Date;
};

const toWatch = (r: WatchRow): RetentionWatchlistItem => ({
  id: r.id,
  userId: r.userId,
  kind: r.kind,
  sportKey: r.sportKey as SportKey,
  targetId: r.targetId,
  label: r.label,
  createdAt: iso(r.createdAt),
  updatedAt: iso(r.updatedAt),
});
const toRule = (r: RuleRow): RetentionAlertRule => ({
  id: r.id,
  userId: r.userId,
  kind: r.kind,
  enabled: r.enabled,
  sportKey: (r.sportKey as SportKey | null) ?? null,
  targetId: r.targetId,
  threshold: r.threshold,
  leadMinutes: r.leadMinutes,
  createdAt: iso(r.createdAt),
  updatedAt: iso(r.updatedAt),
});
const toPrefs = (r: PrefsRow): UserRetentionPrefs => ({
  id: r.id,
  userId: r.userId,
  timezone: r.timezone,
  weeklyDigestDay: r.weeklyDigestDay as RetentionDigestDay,
  weeklyDigestHour: r.weeklyDigestHour,
  alertLineMoves: r.alertLineMoves,
  alertGameStarts: r.alertGameStarts,
  alertNewInsights: r.alertNewInsights,
  defaultSportKey: r.defaultSportKey as SportKey,
  createdAt: iso(r.createdAt),
  updatedAt: iso(r.updatedAt),
});

/**
 * Postgres-backed retention repository. Watchlist lives in
 * "RetentionWatchlistItem", alert rules in "RetentionAlertRule", retention
 * prefs in "UserRetentionPrefs" (all created by 20261231190000_retention_p4,
 * FK to User added by 20270102001000_retention_user_fk).
 *
 * Every read, update and delete filters by the signed-in user's id as well as
 * the row id, so one user can never read, change or delete another user's rows.
 * Alert delivery is unchanged and stays no-op.
 */
export class PrismaRetentionStore implements RetentionRepository {
  readonly impl = "db" as const;

  async listWatchlist(userId: string): Promise<RetentionWatchlistItem[]> {
    if (!userId || NON_ACCOUNT_USER_IDS.has(userId)) return [];
    try {
      const rows = await prisma.retentionWatchlistItem.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
      });
      return rows.map((r) => toWatch(r as WatchRow));
    } catch (err) {
      return fail("listWatchlist", err);
    }
  }

  async addWatchlist(
    userId: string,
    input: CreateWatchlistInput,
  ): Promise<RetentionWatchlistItem> {
    requireAccount(userId);
    try {
      const row = await prisma.retentionWatchlistItem.create({
        data: {
          userId,
          kind: input.kind,
          sportKey: input.sportKey,
          targetId: input.targetId,
          label: input.label,
        },
      });
      return toWatch(row as WatchRow);
    } catch (err) {
      if (prismaCode(err) === "P2002") {
        throw new RetentionConflictError(
          "that team or game is already on the watchlist",
        );
      }
      return fail("addWatchlist", err);
    }
  }

  async removeWatchlist(
    userId: string,
    id: string,
  ): Promise<RetentionWatchlistItem> {
    requireAccount(userId);
    try {
      const existing = await prisma.retentionWatchlistItem.findFirst({
        where: { id, userId },
      });
      if (!existing) {
        throw new RetentionNotFoundError("watchlist item not found");
      }
      await prisma.retentionWatchlistItem.deleteMany({ where: { id, userId } });
      return toWatch(existing as WatchRow);
    } catch (err) {
      return fail("removeWatchlist", err);
    }
  }

  async listAlertRules(userId: string): Promise<RetentionAlertRule[]> {
    if (!userId || NON_ACCOUNT_USER_IDS.has(userId)) return [];
    try {
      const rows = await prisma.retentionAlertRule.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
      });
      return rows.map((r) => toRule(r as RuleRow));
    } catch (err) {
      return fail("listAlertRules", err);
    }
  }

  async addAlertRule(
    userId: string,
    input: CreateAlertRuleInput,
  ): Promise<RetentionAlertRule> {
    requireAccount(userId);
    try {
      const row = await prisma.retentionAlertRule.create({
        data: {
          userId,
          kind: input.kind,
          enabled: input.enabled ?? true,
          sportKey: input.sportKey ?? null,
          targetId: input.targetId ?? null,
          threshold: input.kind === "LINE_MOVE" ? (input.threshold ?? 1) : null,
          leadMinutes:
            input.kind === "GAME_START" ? (input.leadMinutes ?? 60) : null,
        },
      });
      return toRule(row as RuleRow);
    } catch (err) {
      return fail("addAlertRule", err);
    }
  }

  async updateAlertRule(
    userId: string,
    id: string,
    input: UpdateAlertRuleInput,
  ): Promise<RetentionAlertRule> {
    requireAccount(userId);
    try {
      const existing = await prisma.retentionAlertRule.findFirst({
        where: { id, userId },
      });
      if (!existing) {
        throw new RetentionNotFoundError("alert rule not found");
      }
      const data: Record<string, unknown> = {};
      if (input.enabled !== undefined) data.enabled = input.enabled;
      if (input.sportKey !== undefined) data.sportKey = input.sportKey;
      if (input.targetId !== undefined) data.targetId = input.targetId;
      if (input.threshold !== undefined) data.threshold = input.threshold;
      if (input.leadMinutes !== undefined) data.leadMinutes = input.leadMinutes;
      await prisma.retentionAlertRule.updateMany({
        where: { id, userId },
        data,
      });
      const next = await prisma.retentionAlertRule.findFirst({
        where: { id, userId },
      });
      if (!next) throw new RetentionNotFoundError("alert rule not found");
      return toRule(next as RuleRow);
    } catch (err) {
      return fail("updateAlertRule", err);
    }
  }

  async removeAlertRule(
    userId: string,
    id: string,
  ): Promise<RetentionAlertRule> {
    requireAccount(userId);
    try {
      const existing = await prisma.retentionAlertRule.findFirst({
        where: { id, userId },
      });
      if (!existing) {
        throw new RetentionNotFoundError("alert rule not found");
      }
      await prisma.retentionAlertRule.deleteMany({ where: { id, userId } });
      return toRule(existing as RuleRow);
    } catch (err) {
      return fail("removeAlertRule", err);
    }
  }

  async getPrefs(userId: string): Promise<UserRetentionPrefs> {
    if (!userId || NON_ACCOUNT_USER_IDS.has(userId)) {
      return defaultPrefsFor(userId);
    }
    try {
      const row = await prisma.userRetentionPrefs.findUnique({
        where: { userId },
      });
      return row ? toPrefs(row as PrefsRow) : defaultPrefsFor(userId);
    } catch (err) {
      return fail("getPrefs", err);
    }
  }

  async upsertPrefs(
    userId: string,
    input: UpsertRetentionPrefsInput,
  ): Promise<UserRetentionPrefs> {
    requireAccount(userId);
    const patch = validatePrefsPatch(input);
    try {
      const row = await prisma.userRetentionPrefs.upsert({
        where: { userId },
        create: { userId, ...patch },
        update: patch,
      });
      return toPrefs(row as PrefsRow);
    } catch (err) {
      return fail("upsertPrefs", err);
    }
  }
}

export const prismaRetentionStore = new PrismaRetentionStore();
