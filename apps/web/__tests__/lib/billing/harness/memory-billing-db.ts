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

export type MemoryInvoiceMap = {
  invoiceId: string;
  customerId: string | null;
  subscriptionId: string | null;
  userId: string | null;
};

export type MemoryPaymentIntentMap = {
  paymentIntentId: string;
  invoiceId: string | null;
};

export type MemoryChargeMap = {
  chargeId: string;
  paymentIntentId: string;
};

export type MemoryPendingDispute = {
  disputeId: string;
  chargeId: string | null;
  paymentIntentId: string | null;
  eventCreated: number;
  status: string | null;
  closed: boolean;
  createdAt: Date;
};

export type MemoryClosedDispute = {
  disputeId: string;
  status: string;
  eventCreated: number;
  createdAt: Date;
};

export type MemoryPendingCheckout = {
  id: string;
  userId: string;
  plan: string;
  sessionId: string | null;
  stripeExpiresAt: Date | null;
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
  if (filter && typeof filter === "object") {
    if ("lt" in filter) {
      const lt = (filter as { lt?: Date }).lt;
      return lt instanceof Date && dateLt(value, lt);
    }
    if ("lte" in filter) {
      const lte = (filter as { lte?: Date }).lte;
      return (
        lte instanceof Date &&
        value instanceof Date &&
        value.getTime() <= lte.getTime()
      );
    }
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
  if ("billingDisputeId" in clause) {
    if (row.billingDisputeId !== clause.billingDisputeId) return false;
  }
  if ("refundRevokedAt" in clause) {
    const filter = clause.refundRevokedAt;
    if (filter === null && row.refundRevokedAt != null) {
      return false;
    }
    if (
      filter &&
      typeof filter === "object" &&
      "not" in filter &&
      (filter as { not?: unknown }).not === null &&
      row.refundRevokedAt == null
    ) {
      return false;
    }
    if (
      filter !== null &&
      filter !== undefined &&
      !(typeof filter === "object" && "not" in filter) &&
      row.refundRevokedAt !== filter
    ) {
      return false;
    }
  }
  if ("stripeSubscriptionId" in clause) {
    const expected = clause.stripeSubscriptionId;
    if (
      expected &&
      typeof expected === "object" &&
      "not" in (expected as object)
    ) {
      if (row.stripeSubscriptionId === (expected as { not?: unknown }).not) {
        return false;
      }
    } else if (!matchesScalar(row.stripeSubscriptionId, expected)) {
      return false;
    }
  }
  if ("subscriptionStatus" in clause) {
    const expected = clause.subscriptionStatus;
    if (
      expected &&
      typeof expected === "object" &&
      "not" in (expected as object)
    ) {
      if (row.subscriptionStatus === (expected as { not?: unknown }).not) {
        return false;
      }
    } else if (!matchesScalar(row.subscriptionStatus, expected)) {
      return false;
    }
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
  if (Array.isArray(clause.AND)) {
    if (
      !(clause.AND as Record<string, unknown>[]).every((part) =>
        matchesUserClause(row, part),
      )
    ) {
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
  const invoiceMaps: MemoryInvoiceMap[] = [];
  const paymentIntentMaps: MemoryPaymentIntentMap[] = [];
  const chargeMaps: MemoryChargeMap[] = [];
  const pendingDisputes: MemoryPendingDispute[] = [];
  const closedDisputes: MemoryClosedDispute[] = [];
  const pendingCheckouts: MemoryPendingCheckout[] = [];
  let findUniqueImpl: ((args: unknown) => Promise<unknown>) | null = null;
  let updateImpl: ((args: unknown) => Promise<unknown>) | null = null;
  let updateManyImpl: ((args: unknown) => Promise<unknown>) | null = null;
  let beforeUserUpdateMany:
    | ((args: { where: Record<string, unknown> }) => void)
    | null = null;
  let afterUserFindUnique:
    | ((
        args: {
          where: Record<string, unknown>;
          select?: Record<string, boolean>;
        },
        row: Record<string, unknown> | null,
      ) => Promise<Record<string, unknown> | null>)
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
        const picked = row
          ? pick(row as unknown as Record<string, unknown>, args.select)
          : null;
        if (afterUserFindUnique) return afterUserFindUnique(args, picked);
        return picked;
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
    stripeInvoiceMap: {
      async findUnique({
        where,
        select,
      }: {
        where: { invoiceId: string };
        select?: Record<string, boolean>;
      }) {
        const row = invoiceMaps.find((m) => m.invoiceId === where.invoiceId);
        if (!row) return null;
        return pick(row as unknown as Record<string, unknown>, select);
      },
      async upsert({
        where,
        create,
        update,
      }: {
        where: { invoiceId: string };
        create: MemoryInvoiceMap;
        update: Partial<MemoryInvoiceMap>;
      }) {
        const existing = invoiceMaps.find(
          (m) => m.invoiceId === where.invoiceId,
        );
        if (existing) {
          Object.assign(existing, update);
          return { ...existing };
        }
        invoiceMaps.push({ ...create });
        return { ...create };
      },
    },
    stripePaymentIntentMap: {
      async findUnique({
        where,
        select,
      }: {
        where: { paymentIntentId: string };
        select?: Record<string, boolean>;
      }) {
        const row = paymentIntentMaps.find(
          (m) => m.paymentIntentId === where.paymentIntentId,
        );
        if (!row) return null;
        return pick(row as unknown as Record<string, unknown>, select);
      },
      async upsert({
        where,
        create,
        update,
      }: {
        where: { paymentIntentId: string };
        create: MemoryPaymentIntentMap;
        update: Partial<MemoryPaymentIntentMap>;
      }) {
        const existing = paymentIntentMaps.find(
          (m) => m.paymentIntentId === where.paymentIntentId,
        );
        if (existing) {
          Object.assign(existing, update);
          return { ...existing };
        }
        paymentIntentMaps.push({ ...create });
        return { ...create };
      },
    },
    stripeChargeMap: {
      async findUnique({
        where,
        select,
      }: {
        where: { chargeId: string };
        select?: Record<string, boolean>;
      }) {
        const row = chargeMaps.find((m) => m.chargeId === where.chargeId);
        if (!row) return null;
        return pick(row as unknown as Record<string, unknown>, select);
      },
      async upsert({
        where,
        create,
        update,
      }: {
        where: { chargeId: string };
        create: MemoryChargeMap;
        update: Partial<MemoryChargeMap>;
      }) {
        const existing = chargeMaps.find((m) => m.chargeId === where.chargeId);
        if (existing) {
          Object.assign(existing, update);
          return { ...existing };
        }
        chargeMaps.push({ ...create });
        return { ...create };
      },
    },
    stripePendingDispute: {
      async findUnique({
        where,
        select,
      }: {
        where: { disputeId: string };
        select?: Record<string, boolean>;
      }) {
        const row = pendingDisputes.find(
          (m) => m.disputeId === where.disputeId,
        );
        if (!row) return null;
        return pick(row as unknown as Record<string, unknown>, select);
      },
      async findMany({
        where,
        select,
      }: {
        where?: { disputeId?: string };
        select?: Record<string, boolean>;
      } = {}) {
        const rows = pendingDisputes.filter((row) => {
          if (where?.disputeId) return row.disputeId === where.disputeId;
          return true;
        });
        return rows.map((row) =>
          pick(row as unknown as Record<string, unknown>, select),
        );
      },
      async upsert({
        where,
        create,
        update,
      }: {
        where: { disputeId: string };
        create: MemoryPendingDispute;
        update: Partial<MemoryPendingDispute>;
      }) {
        const existing = pendingDisputes.find(
          (m) => m.disputeId === where.disputeId,
        );
        if (existing) {
          Object.assign(existing, update);
          return { ...existing };
        }
        const row: MemoryPendingDispute = {
          ...create,
          status: create.status ?? null,
          closed: create.closed === true,
          createdAt: create.createdAt ?? new Date(),
        };
        pendingDisputes.push(row);
        return { ...row };
      },
      async deleteMany({ where }: { where: { disputeId: string } }) {
        let count = 0;
        for (let i = pendingDisputes.length - 1; i >= 0; i -= 1) {
          if (pendingDisputes[i].disputeId === where.disputeId) {
            pendingDisputes.splice(i, 1);
            count += 1;
          }
        }
        return { count };
      },
    },
    stripeClosedDispute: {
      async findUnique({
        where,
        select,
      }: {
        where: { disputeId: string };
        select?: Record<string, boolean>;
      }) {
        const row = closedDisputes.find((m) => m.disputeId === where.disputeId);
        if (!row) return null;
        return pick(row as unknown as Record<string, unknown>, select);
      },
      async upsert({
        where,
        create,
        update,
      }: {
        where: { disputeId: string };
        create: MemoryClosedDispute;
        update: Partial<MemoryClosedDispute>;
      }) {
        const existing = closedDisputes.find(
          (m) => m.disputeId === where.disputeId,
        );
        if (existing) {
          Object.assign(existing, update);
          return { ...existing };
        }
        const row: MemoryClosedDispute = {
          ...create,
          createdAt: create.createdAt ?? new Date(),
        };
        closedDisputes.push(row);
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
          stripeExpiresAt: data.stripeExpiresAt ?? null,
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
      async updateMany({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<MemoryPendingCheckout>;
      }) {
        const row = pendingCheckouts.find((p) => p.id === where.id);
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
      async deleteMany({
        where,
      }: {
        where: { userId?: string; id?: string; expiresAt?: unknown };
      }) {
        let count = 0;
        for (let i = pendingCheckouts.length - 1; i >= 0; i -= 1) {
          const row = pendingCheckouts[i];
          if (where.userId && row.userId !== where.userId) continue;
          if (where.id && row.id !== where.id) continue;
          if (
            where.expiresAt !== undefined &&
            !matchesDateFilter(row.expiresAt, where.expiresAt)
          ) {
            continue;
          }
          pendingCheckouts.splice(i, 1);
          count += 1;
        }
        return { count };
      },
    },
  };

  return {
    prisma,
    users,
    events,
    invoiceMaps,
    paymentIntentMaps,
    chargeMaps,
    pendingDisputes,
    closedDisputes,
    pendingCheckouts,
    reset() {
      users.length = 0;
      events.length = 0;
      invoiceMaps.length = 0;
      paymentIntentMaps.length = 0;
      chargeMaps.length = 0;
      pendingDisputes.length = 0;
      closedDisputes.length = 0;
      pendingCheckouts.length = 0;
      findUniqueImpl = null;
      updateImpl = null;
      updateManyImpl = null;
      beforeUserUpdateMany = null;
      afterUserFindUnique = null;
    },
    interceptUserUpdateMany(
      fn: ((args: { where: Record<string, unknown> }) => void) | null,
    ) {
      beforeUserUpdateMany = fn;
    },
    interceptUserFindUnique(
      fn:
        | ((
            args: {
              where: Record<string, unknown>;
              select?: Record<string, boolean>;
            },
            row: Record<string, unknown> | null,
          ) => Promise<Record<string, unknown> | null>)
        | null,
    ) {
      afterUserFindUnique = fn;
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
