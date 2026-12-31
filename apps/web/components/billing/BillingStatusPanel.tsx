import { SubscriptionStatus } from "#prisma";
import type { ReactNode } from "react";

export type BillingStatusPanelProps = {
  subscriptionStatus: SubscriptionStatus | null;
  subscriptionPlan: string | null;
  subscriptionEnd: Date | null;
  graceUntil: Date | null;
  cancelAtPeriodEnd: boolean;
  billingDisputeOpen: boolean;
  entitled: boolean;
  portalAction?: ReactNode;
};

export function formatBillingDate(value: Date | null): string {
  if (!value) return "—";
  return value.toISOString().slice(0, 10);
}

function isPastDue(status: SubscriptionStatus | null): boolean {
  return status === SubscriptionStatus.PAST_DUE;
}

function isCancelledAtPeriodEnd(
  status: SubscriptionStatus | null,
  cancelAtPeriodEnd: boolean,
): boolean {
  return cancelAtPeriodEnd || status === SubscriptionStatus.CANCELLED;
}

function isActiveRenewing(
  status: SubscriptionStatus | null,
  cancelAtPeriodEnd: boolean,
): boolean {
  return status === SubscriptionStatus.ACTIVE && !cancelAtPeriodEnd;
}

export function BillingStatusPanel({
  subscriptionStatus,
  subscriptionPlan,
  subscriptionEnd,
  graceUntil,
  cancelAtPeriodEnd,
  billingDisputeOpen,
  entitled,
  portalAction,
}: BillingStatusPanelProps) {
  const pastDue = isPastDue(subscriptionStatus);
  const cancelling = isCancelledAtPeriodEnd(
    subscriptionStatus,
    cancelAtPeriodEnd,
  );
  const renewing = isActiveRenewing(subscriptionStatus, cancelAtPeriodEnd);

  return (
    <div className="mt-8 space-y-4">
      {pastDue ? (
        <div
          role="alert"
          className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-100"
        >
          <p className="font-semibold">Payment failed</p>
          <p className="mt-1 text-red-100/90">
            We could not collect your latest payment. Update your payment method
            in the billing portal to keep Pro access
            {graceUntil
              ? ` (grace through ${formatBillingDate(graceUntil)})`
              : ""}
            .
          </p>
          {portalAction ? <div className="mt-3">{portalAction}</div> : null}
        </div>
      ) : null}

      {cancelling && entitled ? (
        <div
          role="status"
          className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-4 py-3 text-sm text-amber-100"
        >
          <p className="font-semibold">Cancels at period end</p>
          <p className="mt-1">
            Your subscription is set to cancel. You keep Pro access until{" "}
            {formatBillingDate(subscriptionEnd)}.
          </p>
        </div>
      ) : null}

      {renewing && entitled ? (
        <div
          role="status"
          className="rounded-xl border border-kos-gold/30 bg-kos-gold/10 px-4 py-3 text-sm"
        >
          <p className="font-semibold text-kos-gold">Renewal</p>
          <p className="mt-1 text-gray-200">
            Renews on {formatBillingDate(subscriptionEnd)}.
          </p>
        </div>
      ) : null}

      {subscriptionStatus === SubscriptionStatus.EXPIRED ? (
        <div
          role="status"
          className="rounded-xl border border-white/12 bg-black/30 px-4 py-3 text-sm text-gray-300"
        >
          Pro access has ended.
        </div>
      ) : null}

      <dl className="space-y-3 rounded-2xl border border-white/12 bg-black/30 p-6 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-gray-400">Access</dt>
          <dd>{entitled ? "Pro" : "Free"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-gray-400">Status</dt>
          <dd>{subscriptionStatus ?? "none"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-gray-400">Plan</dt>
          <dd>{subscriptionPlan ?? "—"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-gray-400">
            {renewing
              ? "Renews on"
              : cancelling
                ? "Access until"
                : "Current period end"}
          </dt>
          <dd>{formatBillingDate(subscriptionEnd)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-gray-400">Grace until</dt>
          <dd>{formatBillingDate(graceUntil)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-gray-400">Cancel at period end</dt>
          <dd>{cancelAtPeriodEnd ? "Yes" : "No"}</dd>
        </div>
        {billingDisputeOpen ? (
          <div className="flex justify-between gap-4 text-red-400">
            <dt>Dispute</dt>
            <dd>Open — Pro access revoked</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}
