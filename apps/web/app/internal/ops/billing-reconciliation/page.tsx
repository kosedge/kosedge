import Link from "next/link";
import { forbidden, redirect } from "next/navigation";
import { getStaffAccessState } from "@/lib/auth/staff";
import { prisma } from "@/lib/db";
import { loadOfflineStripeSubscriptions } from "@/lib/billing/offline-stripe";
import { reconcileEntitlements } from "@/lib/billing/reconciliation";
import { pendingDisputesOlderThanOneHour } from "@/lib/billing/payment-mapping";
import { sanitizeOpsPayload } from "@/lib/ops-dashboard/sanitize";

export const dynamic = "force-dynamic";

export default async function BillingReconciliationPage() {
  const access = await getStaffAccessState();
  if (access === "unauthenticated") {
    redirect("/auth/signin?callbackUrl=/internal/ops/billing-reconciliation");
  }
  if (access !== "authorized") {
    forbidden();
  }

  const [stored, stripeSubs, pendingDisputes] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
        subscriptionStatus: true,
        subscriptionEnd: true,
        cancelAtPeriodEnd: true,
      },
    }),
    loadOfflineStripeSubscriptions(),
    prisma.stripePendingDispute.findMany({
      select: { disputeId: true, createdAt: true },
    }),
  ]);

  const report = sanitizeOpsPayload({
    ...reconcileEntitlements(
      stored.map((row) => ({
        userId: row.id,
        stripeCustomerId: row.stripeCustomerId,
        stripeSubscriptionId: row.stripeSubscriptionId,
        subscriptionStatus: row.subscriptionStatus,
        subscriptionEnd: row.subscriptionEnd,
        cancelAtPeriodEnd: row.cancelAtPeriodEnd,
      })),
      stripeSubs,
    ),
    pendingUnresolvedDisputesOlderThanOneHour:
      pendingDisputesOlderThanOneHour(pendingDisputes),
  });

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-kos-gold">
        Staff only
      </p>
      <h1 className="mt-2 text-3xl font-bold text-kos-text">
        Billing reconciliation
      </h1>
      <p className="mt-2 text-sm text-white/65">
        Read-only compare of an offline mocked Stripe snapshot with stored
        entitlements. The Stripe side is test-filled only (never live Stripe
        HTTP). Internal user ids only — no customer PII.
      </p>
      <p className="mt-2 text-xs text-white/50">
        Source: {report.stripeSource}. Generated {report.generatedAt}.
      </p>

      <Link
        href="/internal/ops"
        className="mt-4 inline-block text-sm text-kos-gold hover:underline"
      >
        ← Ops dashboard
      </Link>

      <dl className="mt-8 grid gap-3 rounded-2xl border border-kos-border bg-kos-surface/50 p-5 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-white/55">Missing</dt>
          <dd className="mt-1 text-lg font-semibold">
            {report.counts.missing}
          </dd>
        </div>
        <div>
          <dt className="text-white/55">Extra</dt>
          <dd className="mt-1 text-lg font-semibold">{report.counts.extra}</dd>
        </div>
        <div>
          <dt className="text-white/55">Expired</dt>
          <dd className="mt-1 text-lg font-semibold">
            {report.counts.expired}
          </dd>
        </div>
        <div>
          <dt className="text-white/55">Matched</dt>
          <dd className="mt-1 text-lg font-semibold">
            {report.counts.matched}
          </dd>
        </div>
      </dl>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-kos-text">
          Pending unresolved disputes older than 1 hour
        </h2>
        {report.pendingUnresolvedDisputesOlderThanOneHour.length === 0 ? (
          <p className="mt-2 text-sm text-white/65">None.</p>
        ) : (
          <ul className="mt-2 divide-y divide-white/10 rounded-2xl border border-kos-border">
            {report.pendingUnresolvedDisputesOlderThanOneHour.map((row) => (
              <li key={row.disputeId} className="px-4 py-3 font-mono text-xs">
                dispute={row.disputeId} created={row.createdAt}
              </li>
            ))}
          </ul>
        )}
      </section>

      {report.findings.length === 0 ? (
        <p className="mt-6 text-sm text-white/65">No drift findings.</p>
      ) : (
        <ul className="mt-6 divide-y divide-white/10 rounded-2xl border border-kos-border">
          {report.findings.map((item, index) => (
            <li
              key={`${item.kind}-${item.userId ?? item.stripeSubscriptionId}-${index}`}
              className="px-4 py-3 text-sm"
            >
              <p className="font-semibold uppercase tracking-wide text-kos-gold">
                {item.kind}
              </p>
              <p className="mt-1 text-white/75">{item.detail}</p>
              <p className="mt-1 font-mono text-xs text-white/45">
                user={item.userId ?? "—"} sub={item.stripeSubscriptionId ?? "—"}{" "}
                cus={item.stripeCustomerId ?? "—"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
