import { SubscriptionStatus, UserRole } from "#prisma";
import { watermarkAllows } from "@/lib/billing/sync";

/**
 * In-memory User + StripeWebhookEvent store for the paid-journey harness.
 * Local test DB only — never a networked Stripe call, never production Postgres.
 */

export type MemoryWebhookStatus = "PROCESSING" | "DONE" | "FAILED";

export type MemoryUser = {
  id: string;
  email: string;
  name: string | null;
  password: string | null;
  role: UserRole;
  subscriptionStatus: SubscriptionStatus | null;
  subscriptionPlan: string | null;
  subscriptionStart: Date | null;
  subscriptionEnd: Date | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  stripePriceId: string | null;
  cancelAtPeriodEnd: boolean;
  graceUntil: Date | null;
  billingDisputeOpen: boolean;
  lastStripeEventCreated: number | null;
  lastStripeEventId: string | null;
  billingDisputeId: string | null;
  billingDisputeEventCreated: number | null;
  createdAt: Date;
  updatedAt: Date;
};

export type MemoryWebhookEvent = {
  id: string;
  type: string;
  livemode: boolean;
  status: MemoryWebhookStatus;
  processedAt: Date;
  claimToken: string | null;
  claimedAt: Date | null;
};

type UniqueError = Error & { code: string };

function uniqueConstraintError(): UniqueError {
  const err = new Error("Unique constraint failed") as UniqueError;
  err.code = "P2002";
  return err;
}

function dateLt(value: Date | null, bound: Date): boolean {
  return value instanceof Date && value.getTime() < bound.getTime();
}

function matchesDateFilter(value: Date | null, filter: unknown): boolean {
  if (filter === null) return value == null;
  if (filter && typeof filter === "object" && "lt" in filter) {
    const lt = (filter as { lt?: Date }).lt;
    return lt instanceof Date && dateLt(value, lt);
  }
  return true;
}

function matchesWebhookClause(
  row: MemoryWebhookEvent,
  clause: Record<string, unknown>,
): boolean {
  if (typeof clause.status === "string" && row.status !== clause.status) {
    return false;
  }
  if ("claimToken" in clause && row.claimToken !== clause.claimToken) {
    return false;
  }
  if (
    "claimedAt" in clause &&
    !matchesDateFilter(row.claimedAt, clause.claimedAt)
  ) {
    return false;
  }
  if (Array.isArray(clause.OR)) {
    return (clause.OR as Record<string, unknown>[]).some((part) =>
      matchesWebhookClause(row, part),
    );
  }
  return true;
}

function matchesWebhookWhere(
  row: MemoryWebhookEvent,
  where: Record<string, unknown>,
): boolean {
  if (typeof where.id === "string" && row.id !== where.id) return false;
  return matchesWebhookClause(row, where);
}

function notFoundError(): UniqueError {
  const err = new Error("Record to update not found") as UniqueError;
  err.code = "P2025";
  return err;
}

function pick(
  row: Record<string, unknown>,
  select?: Record<string, boolean>,
): Record<string, unknown> {
  if (!select) return { ...row };
  const out: Record<string, unknown> = {};
  for (const [key, on] of Object.entries(select)) {
    if (on) out[key] = row[key];
  }
  return out;
}

export function createMemoryBillingDb() {
  const users: MemoryUser[] = [];
  const events: MemoryWebhookEvent[] = [];
  let findUniqueImpl: ((args: unknown) => Promise<unknown>) | null = null;
  let updateImpl: ((args: unknown) => Promise<unknown>) | null = null;
  let updateManyImpl: ((args: unknown) => Promise<unknown>) | null = null;

  function findUser(where: Record<string, unknown>): MemoryUser | undefined {
    if (typeof where.id === "string") {
      return users.find((u) => u.id === where.id);
    }
    if (typeof where.email === "string") {
      return users.find((u) => u.email === where.email);
    }
    if (typeof where.stripeCustomerId === "string") {
      return users.find((u) => u.stripeCustomerId === where.stripeCustomerId);
    }
    if (typeof where.stripeSubscriptionId === "string") {
      return users.find(
        (u) => u.stripeSubscriptionId === where.stripeSubscriptionId,
      );
    }
    return undefined;
  }

  const prisma = {
    async $queryRaw(strings: TemplateStringsArray, ...values: unknown[]) {
      const sql = Array.from(strings).join("");
      if (!sql.includes("lower(") || !sql.includes("=") || sql.match(/like/i)) {
        return [];
      }
      const email = String(values[0] ?? "");
      const needle = email.toLowerCase();
      return users
        .filter((u) => u.email.toLowerCase() === needle)
        .map((u) => ({
          id: u.id,
          email: u.email,
          password: u.password,
          name: u.name,
          image: null,
          role: u.role,
          emailVerified: null,
        }));
    },
    stripeWebhookEvent: {
      async create({
        data,
      }: {
        data: Partial<MemoryWebhookEvent> & { id: string; type: string };
      }) {
        if (events.some((e) => e.id === data.id)) {
          throw uniqueConstraintError();
        }
        const row: MemoryWebhookEvent = {
          id: data.id,
          type: data.type,
          livemode: data.livemode === true,
          status: data.status ?? "PROCESSING",
          processedAt: data.processedAt ?? new Date(),
          claimToken: data.claimToken ?? null,
          claimedAt: data.claimedAt ?? null,
        };
        events.push(row);
        return { ...row };
      },
      async findUnique({
        where,
        select,
      }: {
        where: { id: string };
        select?: Record<string, boolean>;
      }) {
        const row = events.find((e) => e.id === where.id);
        if (!row) return null;
        return pick(row as unknown as Record<string, unknown>, select);
      },
      async update({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<MemoryWebhookEvent>;
      }) {
        const row = events.find((e) => e.id === where.id);
        if (!row) throw notFoundError();
        Object.assign(row, data);
        return { ...row };
      },
      async updateMany({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Partial<MemoryWebhookEvent>;
      }) {
        const row = events.find((e) => e.id === where.id);
        if (!row) return { count: 0 };
        if (!matchesWebhookWhere(row, where)) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
      async delete({ where }: { where: { id: string } }) {
        const idx = events.findIndex((e) => e.id === where.id);
        if (idx >= 0) events.splice(idx, 1);
        return {};
      },
    },
    user: {
      async findUnique(args: {
        where: Record<string, unknown>;
        select?: Record<string, boolean>;
      }) {
        if (findUniqueImpl) return findUniqueImpl(args);
        const row = findUser(args.where);
        if (!row) return null;
        return pick(row as unknown as Record<string, unknown>, args.select);
      },
      async findFirst(args: {
        where: Record<string, unknown>;
        select?: Record<string, boolean>;
      }) {
        const emailFilter = args.where.email;
        if (
          emailFilter &&
          typeof emailFilter === "object" &&
          emailFilter !== null &&
          "equals" in emailFilter
        ) {
          const equals = String(
            (emailFilter as { equals: unknown }).equals ?? "",
          );
          const mode = (emailFilter as { mode?: string }).mode;
          const row = users.find((u) =>
            mode === "insensitive"
              ? u.email.toLowerCase() === equals.toLowerCase()
              : u.email === equals,
          );
          if (!row) return null;
          return pick(row as unknown as Record<string, unknown>, args.select);
        }
        const row = findUser(args.where);
        if (!row) return null;
        return pick(row as unknown as Record<string, unknown>, args.select);
      },
      async create({
        data,
        select,
      }: {
        data: Partial<MemoryUser> & { email: string };
        select?: Record<string, boolean>;
      }) {
        const now = new Date();
        const row: MemoryUser = {
          id:
            data.id ??
            (users.length === 0 ? "user_1" : `user_${users.length + 1}`),
          email: data.email,
          name: data.name ?? null,
          password: data.password ?? null,
          role: data.role ?? UserRole.USER,
          subscriptionStatus: data.subscriptionStatus ?? null,
          subscriptionPlan: data.subscriptionPlan ?? null,
          subscriptionStart: data.subscriptionStart ?? null,
          subscriptionEnd: data.subscriptionEnd ?? null,
          stripeCustomerId: data.stripeCustomerId ?? null,
          stripeSubscriptionId: data.stripeSubscriptionId ?? null,
          stripePriceId: data.stripePriceId ?? null,
          cancelAtPeriodEnd: data.cancelAtPeriodEnd ?? false,
          graceUntil: data.graceUntil ?? null,
          billingDisputeOpen: data.billingDisputeOpen ?? false,
          lastStripeEventCreated: data.lastStripeEventCreated ?? null,
          lastStripeEventId: data.lastStripeEventId ?? null,
          billingDisputeId: data.billingDisputeId ?? null,
          billingDisputeEventCreated: data.billingDisputeEventCreated ?? null,
          createdAt: now,
          updatedAt: now,
        };
        if (
          row.stripeSubscriptionId &&
          users.some((u) => u.stripeSubscriptionId === row.stripeSubscriptionId)
        ) {
          throw uniqueConstraintError();
        }
        if (
          row.stripeCustomerId &&
          users.some((u) => u.stripeCustomerId === row.stripeCustomerId)
        ) {
          throw uniqueConstraintError();
        }
        users.push(row);
        return pick(row as unknown as Record<string, unknown>, select);
      },
      async update({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<MemoryUser>;
      }) {
        if (updateImpl) return updateImpl({ where, data });
        const row = findUser(where);
        if (!row) throw notFoundError();
        if (
          typeof data.stripeSubscriptionId === "string" &&
          users.some(
            (u) =>
              u.id !== row.id &&
              u.stripeSubscriptionId === data.stripeSubscriptionId,
          )
        ) {
          throw uniqueConstraintError();
        }
        Object.assign(row, data, { updatedAt: new Date() });
        return { ...row };
      },
      async updateMany({
        where,
        data,
      }: {
        where: {
          id: string;
          OR?: unknown;
          stripeSubscriptionId?: string | null;
          stripeCustomerId?: string | null;
        };
        data: Partial<MemoryUser> & {
          lastStripeEventCreated?: number;
          lastStripeEventId?: string;
        };
      }) {
        if (updateManyImpl) return updateManyImpl({ where, data });
        const row = findUser({ id: where.id });
        if (!row) return { count: 0 };
        if (
          "stripeSubscriptionId" in where &&
          where.stripeSubscriptionId === null &&
          row.stripeSubscriptionId !== null
        ) {
          return { count: 0 };
        }
        if (
          "stripeCustomerId" in where &&
          where.stripeCustomerId === null &&
          row.stripeCustomerId !== null
        ) {
          return { count: 0 };
        }
        if (
          typeof data.lastStripeEventCreated === "number" &&
          typeof data.lastStripeEventId === "string" &&
          !watermarkAllows(
            row.lastStripeEventCreated,
            row.lastStripeEventId,
            data.lastStripeEventCreated,
            data.lastStripeEventId,
          )
        ) {
          return { count: 0 };
        }
        if (
          typeof data.stripeSubscriptionId === "string" &&
          users.some(
            (u) =>
              u.id !== row.id &&
              u.stripeSubscriptionId === data.stripeSubscriptionId,
          )
        ) {
          throw uniqueConstraintError();
        }
        Object.assign(row, data, { updatedAt: new Date() });
        return { count: 1 };
      },
    },
  };

  return {
    prisma,
    users,
    events,
    reset() {
      users.length = 0;
      events.length = 0;
      findUniqueImpl = null;
      updateImpl = null;
      updateManyImpl = null;
    },
    failFindUnique(error: Error = new Error("db down")) {
      findUniqueImpl = async () => {
        throw error;
      };
    },
    failUpdate(error: Error = new Error("db down")) {
      updateImpl = async () => {
        throw error;
      };
      updateManyImpl = async () => {
        throw error;
      };
    },
    clearOverrides() {
      findUniqueImpl = null;
      updateImpl = null;
      updateManyImpl = null;
    },
    userById(id: string) {
      return users.find((u) => u.id === id) ?? null;
    },
  };
}

export type MemoryBillingDb = ReturnType<typeof createMemoryBillingDb>;
