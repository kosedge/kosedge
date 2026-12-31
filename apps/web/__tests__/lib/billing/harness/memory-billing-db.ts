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
  refundRevokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type MemoryPaymentMapping = {
  id: string;
  chargeId: string | null;
  paymentIntentId: string | null;
  userId: string;
  subscriptionId: string | null;
};

export type MemoryPendingCheckout = {
  id: string;
  userId: string;
  plan: string;
  sessionId: string | null;
  idempotencyKey: string;
  expiresAt: Date;
  createdAt: Date;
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

function matchesScalar(actual: unknown, expected: unknown): boolean {
  if (expected === undefined) return true;
  if (expected === null) return actual == null;
  if (
    expected &&
    typeof expected === "object" &&
    "lt" in (expected as object)
  ) {
    const lt = (expected as { lt?: unknown }).lt;
    if (typeof lt === "number" && typeof actual === "number") {
      return actual < lt;
    }
    if (typeof lt === "string" && typeof actual === "string") {
      return actual < lt;
    }
    return false;
  }
  return actual === expected;
}

function matchesUserClause(
  row: MemoryUser,
  clause: Record<string, unknown>,
): boolean {
  if (typeof clause.id === "string" && row.id !== clause.id) return false;
  if ("billingDisputeOpen" in clause) {
    if (row.billingDisputeOpen !== clause.billingDisputeOpen) return false;
  }
  if ("refundRevokedAt" in clause) {
    if (clause.refundRevokedAt === null && row.refundRevokedAt != null) {
      return false;
    }
    if (
      clause.refundRevokedAt !== null &&
      clause.refundRevokedAt !== undefined &&
      row.refundRevokedAt !== clause.refundRevokedAt
    ) {
      return false;
    }
  }
  if (
    "stripeSubscriptionId" in clause &&
    clause.stripeSubscriptionId === null &&
    row.stripeSubscriptionId !== null
  ) {
    return false;
  }
  if (
    "stripeCustomerId" in clause &&
    clause.stripeCustomerId === null &&
    row.stripeCustomerId !== null
  ) {
    return false;
  }
  if ("lastStripeEventCreated" in clause) {
    if (
      !matchesScalar(row.lastStripeEventCreated, clause.lastStripeEventCreated)
    ) {
      return false;
    }
  }
  if ("lastStripeEventId" in clause) {
    if (!matchesScalar(row.lastStripeEventId, clause.lastStripeEventId)) {
      return false;
    }
  }
  if (Array.isArray(clause.OR)) {
    return (clause.OR as Record<string, unknown>[]).some((part) =>
      matchesUserClause(row, part),
    );
  }
  return true;
}

export function createMemoryBillingDb() {
  const users: MemoryUser[] = [];
  const events: MemoryWebhookEvent[] = [];
  const mappings: MemoryPaymentMapping[] = [];
  const pendingCheckouts: MemoryPendingCheckout[] = [];
  let findUniqueImpl: ((args: unknown) => Promise<unknown>) | null = null;
  let updateImpl: ((args: unknown) => Promise<unknown>) | null = null;
  let updateManyImpl: ((args: unknown) => Promise<unknown>) | null = null;
  let beforeUserUpdateMany:
    | ((args: { where: Record<string, unknown> }) => void)
    | null = null;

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
          refundRevokedAt: data.refundRevokedAt ?? null,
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
        where: Record<string, unknown> & { id: string };
        data: Partial<MemoryUser> & {
          lastStripeEventCreated?: number;
          lastStripeEventId?: string;
        };
      }) {
        if (beforeUserUpdateMany) beforeUserUpdateMany({ where });
        if (updateManyImpl) return updateManyImpl({ where, data });
        const row = findUser({ id: where.id });
        if (!row) return { count: 0 };
        if (!matchesUserClause(row, where)) return { count: 0 };
        if (
          !Array.isArray(where.OR) &&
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
        if (
          typeof data.stripeCustomerId === "string" &&
          users.some(
            (u) =>
              u.id !== row.id && u.stripeCustomerId === data.stripeCustomerId,
          )
        ) {
          throw uniqueConstraintError();
        }
        Object.assign(row, data, { updatedAt: new Date() });
        return { count: 1 };
      },
    },
    stripePaymentMapping: {
      async findUnique({
        where,
        select,
      }: {
        where: {
          chargeId?: string;
          paymentIntentId?: string;
          id?: string;
        };
        select?: Record<string, boolean>;
      }) {
        const row = mappings.find((m) => {
          if (where.chargeId) return m.chargeId === where.chargeId;
          if (where.paymentIntentId)
            return m.paymentIntentId === where.paymentIntentId;
          if (where.id) return m.id === where.id;
          return false;
        });
        if (!row) return null;
        return pick(row as unknown as Record<string, unknown>, select);
      },
      async create({
        data,
      }: {
        data: Partial<MemoryPaymentMapping> & { userId: string };
      }) {
        if (
          data.chargeId &&
          mappings.some((m) => m.chargeId === data.chargeId)
        ) {
          throw uniqueConstraintError();
        }
        if (
          data.paymentIntentId &&
          mappings.some((m) => m.paymentIntentId === data.paymentIntentId)
        ) {
          throw uniqueConstraintError();
        }
        const row: MemoryPaymentMapping = {
          id: data.id ?? `map_${mappings.length + 1}`,
          chargeId: data.chargeId ?? null,
          paymentIntentId: data.paymentIntentId ?? null,
          userId: data.userId,
          subscriptionId: data.subscriptionId ?? null,
        };
        mappings.push(row);
        return { ...row };
      },
      async update({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<MemoryPaymentMapping>;
      }) {
        const row = mappings.find((m) => m.id === where.id);
        if (!row) throw notFoundError();
        Object.assign(row, data);
        return { ...row };
      },
      async upsert({
        where,
        create,
        update,
      }: {
        where: { chargeId?: string; paymentIntentId?: string };
        create: Partial<MemoryPaymentMapping> & { userId: string };
        update: Partial<MemoryPaymentMapping>;
      }) {
        const existing = mappings.find((m) => {
          if (where.chargeId) return m.chargeId === where.chargeId;
          if (where.paymentIntentId)
            return m.paymentIntentId === where.paymentIntentId;
          return false;
        });
        if (existing) {
          Object.assign(existing, update);
          return { ...existing };
        }
        const row: MemoryPaymentMapping = {
          id: create.id ?? `map_${mappings.length + 1}`,
          chargeId: create.chargeId ?? where.chargeId ?? null,
          paymentIntentId: create.paymentIntentId ?? null,
          userId: create.userId,
          subscriptionId: create.subscriptionId ?? null,
        };
        mappings.push(row);
        return { ...row };
      },
    },
    stripePendingCheckout: {
      async findUnique({
        where,
      }: {
        where: {
          id?: string;
          userId_plan?: { userId: string; plan: string };
          idempotencyKey?: string;
        };
      }) {
        return (
          pendingCheckouts.find((p) => {
            if (where.id) return p.id === where.id;
            if (where.idempotencyKey)
              return p.idempotencyKey === where.idempotencyKey;
            if (where.userId_plan) {
              return (
                p.userId === where.userId_plan.userId &&
                p.plan === where.userId_plan.plan
              );
            }
            return false;
          }) ?? null
        );
      },
      async create({
        data,
      }: {
        data: Partial<MemoryPendingCheckout> & {
          userId: string;
          plan: string;
          idempotencyKey: string;
          expiresAt: Date;
        };
      }) {
        if (
          pendingCheckouts.some(
            (p) => p.userId === data.userId && p.plan === data.plan,
          ) ||
          pendingCheckouts.some((p) => p.idempotencyKey === data.idempotencyKey)
        ) {
          throw uniqueConstraintError();
        }
        const row: MemoryPendingCheckout = {
          id: data.id ?? `pend_${pendingCheckouts.length + 1}`,
          userId: data.userId,
          plan: data.plan,
          sessionId: data.sessionId ?? null,
          idempotencyKey: data.idempotencyKey,
          expiresAt: data.expiresAt,
          createdAt: data.createdAt ?? new Date(),
        };
        pendingCheckouts.push(row);
        return { ...row };
      },
      async update({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<MemoryPendingCheckout>;
      }) {
        const row = pendingCheckouts.find((p) => p.id === where.id);
        if (!row) throw notFoundError();
        Object.assign(row, data);
        return { ...row };
      },
      async delete({ where }: { where: { id: string } }) {
        const idx = pendingCheckouts.findIndex((p) => p.id === where.id);
        if (idx < 0) throw notFoundError();
        pendingCheckouts.splice(idx, 1);
        return {};
      },
      async deleteMany({ where }: { where: { userId: string } }) {
        let count = 0;
        for (let i = pendingCheckouts.length - 1; i >= 0; i -= 1) {
          if (pendingCheckouts[i].userId === where.userId) {
            pendingCheckouts.splice(i, 1);
            count += 1;
          }
        }
        return { count };
      },
    },
  };

  return {
    prisma,
    users,
    events,
    mappings,
    pendingCheckouts,
    reset() {
      users.length = 0;
      events.length = 0;
      mappings.length = 0;
      pendingCheckouts.length = 0;
      findUniqueImpl = null;
      updateImpl = null;
      updateManyImpl = null;
      beforeUserUpdateMany = null;
    },
    interceptUserUpdateMany(
      fn: ((args: { where: Record<string, unknown> }) => void) | null,
    ) {
      beforeUserUpdateMany = fn;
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
