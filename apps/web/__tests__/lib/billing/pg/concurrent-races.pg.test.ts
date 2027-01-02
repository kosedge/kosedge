import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, SubscriptionStatus } from "#prisma";
import pg from "pg";
import type { StripeEventLike } from "@/lib/billing/webhooks";
import { readBillingPgState } from "./pg-state";
import checkoutNewSub from "../fixtures/checkout-session-completed-new-sub.json";
import checkoutUnpaid from "../fixtures/checkout-session-completed-unpaid.json";
import subscriptionCreated from "../fixtures/subscription-created.json";
import subscriptionCancelAtPeriodEnd from "../fixtures/subscription-updated-cancel-at-period-end.json";
import chargeRefundedFull from "../fixtures/charge-refunded-full.json";
import disputeCreated from "../fixtures/charge-dispute-created.json";
import disputeClosedWon from "../fixtures/charge-dispute-closed-won.json";
import invoicePaid from "../fixtures/invoice-paid.json";
import invoicePaymentPaid from "../fixtures/invoice-payment-paid.json";
import chargeSucceeded from "../fixtures/charge-succeeded.json";

const required = process.env.BILLING_PG_INTEGRATION === "1";

type FindUniqueRow = Record<string, unknown> | null;
type FindUniqueIntercept = (
  args: unknown,
  row: FindUniqueRow,
) => Promise<FindUniqueRow> | FindUniqueRow;

const prismaHolder: {
  client: PrismaClient | null;
  intercept: FindUniqueIntercept | null;
} = { client: null, intercept: null };

vi.mock("@/lib/db", () => ({
  get prisma() {
    const client = prismaHolder.client;
    if (!client) {
      throw new Error("billing pg Prisma client is not ready");
    }
    return client;
  },
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  logError: vi.fn(),
}));

const { processStripeEvent, UNRESOLVED_DISPUTE_CODE } =
  await import("@/lib/billing/webhooks");

function asEvent(raw: unknown): StripeEventLike {
  return structuredClone(raw) as StripeEventLike;
}

function withCreated(
  raw: unknown,
  created: number,
  id: string,
): StripeEventLike {
  const event = asEvent(raw);
  event.id = id;
  event.created = created;
  return event;
}

let seq = 0;
function nextIds() {
  seq += 1;
  const n = String(seq).padStart(4, "0");
  return {
    userId: `pg_user_${n}`,
    email: `pg-user-${n}@example.test`,
    customer: `cus_pg_${n}`,
    subA: `sub_pg_a_${n}`,
    subB: `sub_pg_b_${n}`,
    invoice: `in_pg_${n}`,
    pi: `pi_pg_${n}`,
    charge: `ch_pg_${n}`,
    prefix: `evt_pg_${n}`,
  };
}

function stampSubscription(
  raw: unknown,
  ids: ReturnType<typeof nextIds>,
  subId: string,
  created: number,
  eventId: string,
): StripeEventLike {
  const event = withCreated(raw, created, eventId);
  const obj = event.data.object;
  obj.id = subId;
  obj.customer = ids.customer;
  obj.metadata = { ...(obj.metadata as object), userId: ids.userId };
  return event;
}

function stampCheckout(
  raw: unknown,
  ids: ReturnType<typeof nextIds>,
  subId: string,
  created: number,
  eventId: string,
  paymentStatus?: string,
  subscriptionStatus?: string,
): StripeEventLike {
  const event = withCreated(raw, created, eventId);
  const obj = event.data.object;
  obj.client_reference_id = ids.userId;
  obj.customer = ids.customer;
  obj.subscription = subscriptionStatus
    ? { id: subId, object: "subscription", status: subscriptionStatus }
    : subId;
  if (paymentStatus) obj.payment_status = paymentStatus;
  obj.metadata = { userId: ids.userId, plan: "monthly" };
  return event;
}

function stampRefund(
  raw: unknown,
  ids: ReturnType<typeof nextIds>,
  created: number,
  eventId: string,
): StripeEventLike {
  const event = withCreated(raw, created, eventId);
  const obj = event.data.object;
  obj.customer = ids.customer;
  obj.payment_intent = ids.pi;
  obj.id = `${ids.charge}_refund`;
  return event;
}

function stampInvoicePaid(
  raw: unknown,
  ids: ReturnType<typeof nextIds>,
  created: number,
  eventId: string,
): StripeEventLike {
  const event = withCreated(raw, created, eventId);
  const obj = event.data.object;
  obj.id = ids.invoice;
  obj.customer = ids.customer;
  obj.metadata = { userId: ids.userId };
  const parent = obj.parent as {
    subscription_details?: { subscription?: string; metadata?: object };
  };
  if (parent?.subscription_details) {
    parent.subscription_details.subscription = ids.subA;
    parent.subscription_details.metadata = { userId: ids.userId };
  }
  return event;
}

function stampInvoicePaymentPaid(
  raw: unknown,
  ids: ReturnType<typeof nextIds>,
  created: number,
  eventId: string,
): StripeEventLike {
  const event = withCreated(raw, created, eventId);
  const obj = event.data.object;
  obj.invoice = ids.invoice;
  const payment = obj.payment as { payment_intent?: string };
  if (payment) payment.payment_intent = ids.pi;
  return event;
}

function stampChargeSucceeded(
  raw: unknown,
  ids: ReturnType<typeof nextIds>,
  created: number,
  eventId: string,
): StripeEventLike {
  const event = withCreated(raw, created, eventId);
  const obj = event.data.object;
  obj.id = ids.charge;
  obj.customer = ids.customer;
  obj.payment_intent = ids.pi;
  return event;
}

function stampDispute(
  raw: unknown,
  ids: ReturnType<typeof nextIds>,
  created: number,
  eventId: string,
): StripeEventLike {
  const event = withCreated(raw, created, eventId);
  const obj = event.data.object;
  obj.charge = ids.charge;
  obj.payment_intent = ids.pi;
  return event;
}

async function processMaybeUnresolved(
  event: StripeEventLike,
): Promise<"processed" | "duplicate" | "ignored" | "unresolved"> {
  try {
    return await processStripeEvent(event);
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: string }).code === UNRESOLVED_DISPUTE_CODE
    ) {
      return "unresolved";
    }
    throw err;
  }
}

describe.skipIf(!required)(
  "billing concurrent transactions on real Postgres",
  () => {
    let pool: pg.Pool | undefined;
    const originalGrace = process.env.STRIPE_GRACE_PERIOD_DAYS;
    const originalPrice = process.env.STRIPE_PRICE_MONTHLY;

    beforeAll(async () => {
      const state = readBillingPgState();
      expect(state.skipped).toBe(false);
      if (state.skipped) return;
      pool = new pg.Pool({ connectionString: state.url, max: 8 });
      const base = new PrismaClient({
        adapter: new PrismaPg(pool),
      });
      prismaHolder.client = base.$extends({
        query: {
          user: {
            async findUnique({ args, query }) {
              const row = (await query(args)) as FindUniqueRow;
              if (prismaHolder.intercept) {
                return prismaHolder.intercept(args, row);
              }
              return row;
            },
          },
        },
      }) as unknown as PrismaClient;
      process.env.STRIPE_GRACE_PERIOD_DAYS = "3";
      process.env.STRIPE_PRICE_MONTHLY = "price_test_monthly";
    });

    afterAll(async () => {
      prismaHolder.client = null;
      await pool?.end();
      if (originalGrace === undefined)
        delete process.env.STRIPE_GRACE_PERIOD_DAYS;
      else process.env.STRIPE_GRACE_PERIOD_DAYS = originalGrace;
      if (originalPrice === undefined) delete process.env.STRIPE_PRICE_MONTHLY;
      else process.env.STRIPE_PRICE_MONTHLY = originalPrice;
    });

    beforeEach(() => {
      prismaHolder.intercept = null;
      vi.clearAllMocks();
    });

    async function seedUser(ids: ReturnType<typeof nextIds>) {
      const prisma = prismaHolder.client!;
      await prisma.user.create({
        data: {
          id: ids.userId,
          email: ids.email,
          name: "pg user",
          password: "hashed",
        },
      });
    }

    async function loadUser(userId: string) {
      return prismaHolder.client!.user.findUnique({ where: { id: userId } });
    }

    it("refuses to run unless BILLING_PG_INTEGRATION=1", () => {
      expect(process.env.BILLING_PG_INTEGRATION).toBe("1");
    });

    it("duplicate concurrent delivery of the same event grants once", async () => {
      const ids = nextIds();
      await seedUser(ids);
      const event = stampSubscription(
        subscriptionCreated,
        ids,
        ids.subA,
        1_700_000_000,
        `${ids.prefix}_sub_created`,
      );
      const [a, b] = await Promise.all([
        processStripeEvent(event),
        processStripeEvent(structuredClone(event)),
      ]);
      const outcomes = [a, b].sort();
      expect(outcomes).toEqual(["duplicate", "processed"]);
      const user = await loadUser(ids.userId);
      expect(user?.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
      expect(user?.stripeSubscriptionId).toBe(ids.subA);
      const ledger = await prismaHolder.client!.stripeWebhookEvent.findMany({
        where: { id: event.id },
      });
      expect(ledger).toHaveLength(1);
    });

    it("out-of-order older snapshot cannot rewind a newer cancel", async () => {
      const ids = nextIds();
      await seedUser(ids);
      const newer = stampSubscription(
        subscriptionCancelAtPeriodEnd,
        ids,
        ids.subA,
        2_000_000_000,
        `${ids.prefix}_newer_cancel`,
      );
      const older = stampSubscription(
        subscriptionCreated,
        ids,
        ids.subA,
        1_700_000_000,
        `${ids.prefix}_older_created`,
      );
      expect(await processStripeEvent(newer)).toBe("processed");
      expect((await loadUser(ids.userId))?.subscriptionStatus).toBe(
        SubscriptionStatus.CANCELLED,
      );
      expect(await processStripeEvent(older)).toBe("processed");
      const user = await loadUser(ids.userId);
      expect(user?.subscriptionStatus).toBe(SubscriptionStatus.CANCELLED);
      expect(user?.lastStripeEventCreated).toBe(2_000_000_000);
    });

    it("unpaid checkout cannot clear a refund revoke or grant access", async () => {
      const ids = nextIds();
      await seedUser(ids);
      expect(
        await processStripeEvent(
          stampSubscription(
            subscriptionCreated,
            ids,
            ids.subA,
            1_700_000_000,
            `${ids.prefix}_sub_created`,
          ),
        ),
      ).toBe("processed");
      expect(
        await processStripeEvent(
          stampRefund(
            chargeRefundedFull,
            ids,
            1_700_008_300,
            `${ids.prefix}_refund`,
          ),
        ),
      ).toBe("processed");
      const afterRefund = await loadUser(ids.userId);
      expect(afterRefund?.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
      expect(afterRefund?.refundRevokedAt).toBeInstanceOf(Date);

      expect(
        await processStripeEvent(
          stampCheckout(
            checkoutUnpaid,
            ids,
            ids.subB,
            2_000_000_210,
            `${ids.prefix}_unpaid_checkout`,
            "unpaid",
          ),
        ),
      ).toBe("processed");
      const afterUnpaid = await loadUser(ids.userId);
      expect(afterUnpaid?.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
      expect(afterUnpaid?.stripeSubscriptionId).toBe(ids.subA);
      expect(afterUnpaid?.refundRevokedAt).toBeInstanceOf(Date);
    });

    it("refund then trial checkout stays revoked", async () => {
      const ids = nextIds();
      await seedUser(ids);
      expect(
        await processStripeEvent(
          stampSubscription(
            subscriptionCreated,
            ids,
            ids.subA,
            1_700_000_000,
            `${ids.prefix}_sub_created`,
          ),
        ),
      ).toBe("processed");
      expect(
        await processStripeEvent(
          stampRefund(
            chargeRefundedFull,
            ids,
            1_700_008_300,
            `${ids.prefix}_refund`,
          ),
        ),
      ).toBe("processed");
      expect((await loadUser(ids.userId))?.refundRevokedAt).toBeInstanceOf(
        Date,
      );

      expect(
        await processStripeEvent(
          stampCheckout(
            checkoutNewSub,
            ids,
            ids.subB,
            2_000_000_210,
            `${ids.prefix}_trial_checkout`,
            "no_payment_required",
          ),
        ),
      ).toBe("processed");
      const afterTrialCheckout = await loadUser(ids.userId);
      expect(afterTrialCheckout?.subscriptionStatus).toBe(
        SubscriptionStatus.EXPIRED,
      );
      expect(afterTrialCheckout?.stripeSubscriptionId).toBe(ids.subA);
      expect(afterTrialCheckout?.refundRevokedAt).toBeInstanceOf(Date);
    });

    it("refund then trialing sub update stays revoked", async () => {
      const ids = nextIds();
      await seedUser(ids);
      expect(
        await processStripeEvent(
          stampSubscription(
            subscriptionCreated,
            ids,
            ids.subA,
            1_700_000_000,
            `${ids.prefix}_sub_created`,
          ),
        ),
      ).toBe("processed");
      expect(
        await processStripeEvent(
          stampRefund(
            chargeRefundedFull,
            ids,
            1_700_008_300,
            `${ids.prefix}_refund`,
          ),
        ),
      ).toBe("processed");
      expect((await loadUser(ids.userId))?.refundRevokedAt).toBeInstanceOf(
        Date,
      );

      const trialSub = stampSubscription(
        subscriptionCreated,
        ids,
        ids.subB,
        2_000_000_201,
        `${ids.prefix}_trial_sub_b`,
      );
      trialSub.data.object.status = "trialing";
      expect(await processStripeEvent(trialSub)).toBe("processed");
      const afterTrialSub = await loadUser(ids.userId);
      expect(afterTrialSub?.subscriptionStatus).toBe(
        SubscriptionStatus.EXPIRED,
      );
      expect(afterTrialSub?.stripeSubscriptionId).toBe(ids.subA);
      expect(afterTrialSub?.refundRevokedAt).toBeInstanceOf(Date);
    });

    it("refund then paid checkout clears the refund marker without granting", async () => {
      const ids = nextIds();
      await seedUser(ids);
      expect(
        await processStripeEvent(
          stampSubscription(
            subscriptionCreated,
            ids,
            ids.subA,
            1_700_000_000,
            `${ids.prefix}_sub_created`,
          ),
        ),
      ).toBe("processed");
      expect(
        await processStripeEvent(
          stampRefund(
            chargeRefundedFull,
            ids,
            1_700_008_300,
            `${ids.prefix}_refund`,
          ),
        ),
      ).toBe("processed");
      expect((await loadUser(ids.userId))?.refundRevokedAt).toBeInstanceOf(
        Date,
      );

      expect(
        await processStripeEvent(
          stampCheckout(
            checkoutNewSub,
            ids,
            ids.subB,
            2_000_000_200,
            `${ids.prefix}_paid_checkout`,
            "paid",
            "active",
          ),
        ),
      ).toBe("processed");
      const afterPaid = await loadUser(ids.userId);
      expect(afterPaid?.refundRevokedAt).toBeNull();
      expect(afterPaid?.stripeSubscriptionId).toBe(ids.subB);
      expect(afterPaid?.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
    });

    it("refund then paid trial checkout (setup fee) stays revoked", async () => {
      const ids = nextIds();
      await seedUser(ids);
      expect(
        await processStripeEvent(
          stampSubscription(
            subscriptionCreated,
            ids,
            ids.subA,
            1_700_000_000,
            `${ids.prefix}_sub_created`,
          ),
        ),
      ).toBe("processed");
      expect(
        await processStripeEvent(
          stampRefund(
            chargeRefundedFull,
            ids,
            1_700_008_300,
            `${ids.prefix}_refund`,
          ),
        ),
      ).toBe("processed");
      expect((await loadUser(ids.userId))?.refundRevokedAt).toBeInstanceOf(
        Date,
      );

      expect(
        await processStripeEvent(
          stampCheckout(
            checkoutNewSub,
            ids,
            ids.subB,
            2_000_000_210,
            `${ids.prefix}_paid_trial_checkout`,
            "paid",
            "trialing",
          ),
        ),
      ).toBe("processed");
      const afterPaidTrial = await loadUser(ids.userId);
      expect(afterPaidTrial?.subscriptionStatus).toBe(
        SubscriptionStatus.EXPIRED,
      );
      expect(afterPaidTrial?.stripeSubscriptionId).toBe(ids.subA);
      expect(afterPaidTrial?.refundRevokedAt).toBeInstanceOf(Date);
    });

    it("refund then trial later becoming active on the new sub clears", async () => {
      const ids = nextIds();
      await seedUser(ids);
      expect(
        await processStripeEvent(
          stampSubscription(
            subscriptionCreated,
            ids,
            ids.subA,
            1_700_000_000,
            `${ids.prefix}_sub_created`,
          ),
        ),
      ).toBe("processed");
      expect(
        await processStripeEvent(
          stampRefund(
            chargeRefundedFull,
            ids,
            1_700_008_300,
            `${ids.prefix}_refund`,
          ),
        ),
      ).toBe("processed");
      expect((await loadUser(ids.userId))?.refundRevokedAt).toBeInstanceOf(
        Date,
      );
      expect((await loadUser(ids.userId))?.stripeSubscriptionId).toBe(ids.subA);

      expect(
        await processStripeEvent(
          stampCheckout(
            checkoutNewSub,
            ids,
            ids.subB,
            2_000_000_210,
            `${ids.prefix}_trial_checkout`,
            "paid",
            "trialing",
          ),
        ),
      ).toBe("processed");
      expect((await loadUser(ids.userId))?.refundRevokedAt).toBeInstanceOf(
        Date,
      );
      expect((await loadUser(ids.userId))?.stripeSubscriptionId).toBe(ids.subA);

      const laterActive = stampSubscription(
        subscriptionCreated,
        ids,
        ids.subB,
        2_000_000_250,
        `${ids.prefix}_sub_b_active`,
      );
      laterActive.data.object.status = "active";
      expect(await processStripeEvent(laterActive)).toBe("processed");
      const granted = await loadUser(ids.userId);
      expect(granted?.refundRevokedAt).toBeNull();
      expect(granted?.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
      expect(granted?.stripeSubscriptionId).toBe(ids.subB);
    });

    it("paused sub-A update cannot reactivate after refund then paid checkout B", async () => {
      const ids = nextIds();
      await seedUser(ids);
      expect(
        await processStripeEvent(
          stampSubscription(
            subscriptionCreated,
            ids,
            ids.subA,
            1_700_000_000,
            `${ids.prefix}_sub_created`,
          ),
        ),
      ).toBe("processed");
      expect((await loadUser(ids.userId))?.subscriptionStatus).toBe(
        SubscriptionStatus.ACTIVE,
      );

      let releaseRead: (() => void) | undefined;
      const gate = new Promise<void>((resolve) => {
        releaseRead = resolve;
      });
      let sawRead: (() => void) | undefined;
      const readSeen = new Promise<void>((resolve) => {
        sawRead = resolve;
      });
      let paused = false;
      prismaHolder.intercept = async (_args, row) => {
        if (
          !paused &&
          row &&
          row.subscriptionStatus === SubscriptionStatus.ACTIVE &&
          row.stripeSubscriptionId === ids.subA
        ) {
          paused = true;
          const snapshot = { ...row };
          sawRead?.();
          await gate;
          return snapshot;
        }
        return row;
      };

      const pausedA = stampSubscription(
        subscriptionCreated,
        ids,
        ids.subA,
        2_000_000_250,
        `${ids.prefix}_paused_sub_a`,
      );
      const aPromise = processStripeEvent(pausedA);
      await readSeen;

      expect(
        await processStripeEvent(
          stampRefund(
            chargeRefundedFull,
            ids,
            1_700_008_300,
            `${ids.prefix}_refund`,
          ),
        ),
      ).toBe("processed");
      expect((await loadUser(ids.userId))?.subscriptionStatus).toBe(
        SubscriptionStatus.EXPIRED,
      );

      const checkoutEvt = stampCheckout(
        checkoutNewSub,
        ids,
        ids.subB,
        2_000_000_200,
        `${ids.prefix}_checkout_b`,
        "paid",
        "active",
      );
      expect(await processStripeEvent(checkoutEvt)).toBe("processed");
      const afterCheckout = await loadUser(ids.userId);
      expect(afterCheckout?.refundRevokedAt).toBeNull();
      expect(afterCheckout?.stripeSubscriptionId).toBe(ids.subB);
      expect(afterCheckout?.subscriptionStatus).toBe(
        SubscriptionStatus.EXPIRED,
      );

      releaseRead?.();
      expect(await aPromise).toBe("processed");
      const afterRace = await loadUser(ids.userId);
      expect(afterRace?.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
      expect(afterRace?.stripeSubscriptionId).toBe(ids.subB);
      expect(afterRace?.refundRevokedAt).toBeNull();
      expect(afterRace?.lastStripeEventId).toBe(checkoutEvt.id);

      const bGrant = stampSubscription(
        subscriptionCreated,
        ids,
        ids.subB,
        2_000_000_300,
        `${ids.prefix}_sub_b_grant`,
      );
      expect(await processStripeEvent(bGrant)).toBe("processed");
      const granted = await loadUser(ids.userId);
      expect(granted?.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
      expect(granted?.stripeSubscriptionId).toBe(ids.subB);
      expect(granted?.refundRevokedAt).toBeNull();
    });

    it("dispute.created revokes and a same-sub grant cannot restore access while open", async () => {
      const ids = nextIds();
      await seedUser(ids);
      expect(
        await processStripeEvent(
          stampSubscription(
            subscriptionCreated,
            ids,
            ids.subA,
            1_700_000_000,
            `${ids.prefix}_sub_created`,
          ),
        ),
      ).toBe("processed");
      expect(
        await processStripeEvent(
          stampInvoicePaid(
            invoicePaid,
            ids,
            1_700_000_100,
            `${ids.prefix}_invoice_paid`,
          ),
        ),
      ).toBe("processed");
      expect(
        await processStripeEvent(
          stampInvoicePaymentPaid(
            invoicePaymentPaid,
            ids,
            1_700_000_120,
            `${ids.prefix}_invoice_payment_paid`,
          ),
        ),
      ).toBe("processed");
      expect(
        await processStripeEvent(
          stampChargeSucceeded(
            chargeSucceeded,
            ids,
            1_700_000_130,
            `${ids.prefix}_charge_succeeded`,
          ),
        ),
      ).toBe("processed");

      expect(
        await processMaybeUnresolved(
          stampDispute(
            disputeCreated,
            ids,
            1_700_007_200,
            `${ids.prefix}_dispute_created`,
          ),
        ),
      ).toBe("processed");
      const revoked = await loadUser(ids.userId);
      expect(revoked?.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);
      expect(revoked?.billingDisputeOpen).toBe(true);

      const staleGrant = stampSubscription(
        subscriptionCreated,
        ids,
        ids.subA,
        1_700_007_250,
        `${ids.prefix}_stale_grant`,
      );
      expect(await processStripeEvent(staleGrant)).toBe("processed");
      expect((await loadUser(ids.userId))?.subscriptionStatus).toBe(
        SubscriptionStatus.EXPIRED,
      );
      expect((await loadUser(ids.userId))?.billingDisputeOpen).toBe(true);

      expect(
        await processMaybeUnresolved(
          stampDispute(
            disputeClosedWon,
            ids,
            1_700_007_400,
            `${ids.prefix}_dispute_closed`,
          ),
        ),
      ).toBe("processed");
      const closed = await loadUser(ids.userId);
      expect(closed?.billingDisputeOpen).toBe(false);
      expect(closed?.subscriptionStatus).toBe(SubscriptionStatus.EXPIRED);

      const closedRow =
        await prismaHolder.client!.stripeClosedDispute.findUnique({
          where: {
            disputeId: (disputeClosedWon.data.object as { id: string }).id,
          },
        });
      expect(closedRow?.status).toBe("won");
    });
  },
);
