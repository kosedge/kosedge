import { SubscriptionStatus } from "#prisma";
import type { ReactNode } from "react";

export type BillingStatusPanelProps = {
  subscriptionStatus: SubscriptionStatus | null;
  subscriptionPlan: string | null;
  subscriptionEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  billingDisputeOpen: boolean;
  /** Role or paid access. Complimentary PRO/ADMIN stay entitled. */
  entitled: boolean;
  /**
   * Paid-subscription entitlement only (not complimentary role).
   * Ordinary cancel: future subscriptionEnd. Past-due: future graceUntil.
   */
  paidEntitled: boolean;
  /** Desk-granted PRO/ADMIN. Role keeps access after a paid period ends. */
  roleEntitled?: boolean;
  portalAction?: ReactNode;
  now?: Date;
};

export function formatBillingDate(value: Date | null): string {
  if (!value) return "—";
  const time = value.getTime();
  if (!Number.isFinite(time)) return "—";
  return value.toISOString().slice(0, 10);
}

export function hasFutureBillingDate(value: Date | null, now: Date): boolean {
  if (!value) return false;
  const time = value.getTime();
  return Number.isFinite(time) && time > now.getTime();
}

function isPastDueStatus(status: SubscriptionStatus | null): boolean {
  // Stripe incomplete, unpaid, and past_due all store as PAST_DUE.
  return status === SubscriptionStatus.PAST_DUE;
}

export function periodEndFieldLabel(input: {
  subscriptionStatus: SubscriptionStatus | null;
  cancelAtPeriodEnd: boolean;
  paidEntitled: boolean;
  roleEntitled: boolean;
  subscriptionEnd: Date | null;
  now: Date;
}): string {
  const futureEnd = hasFutureBillingDate(input.subscriptionEnd, input.now);
  if (
    input.subscriptionStatus === SubscriptionStatus.ACTIVE &&
    !input.cancelAtPeriodEnd &&
    futureEnd
  ) {
    return "Renews on";
  }
  const ordinaryCancel =
    input.subscriptionStatus === SubscriptionStatus.CANCELLED ||
    (input.cancelAtPeriodEnd &&
      input.subscriptionStatus !== SubscriptionStatus.EXPIRED &&
      input.subscriptionStatus !== SubscriptionStatus.PAST_DUE);
  if (
    ordinaryCancel &&
    input.paidEntitled &&
    futureEnd &&
    !input.roleEntitled
  ) {
    return "Access until";
  }
  return "Current period end";
}

export function BillingStatusPanel({
  subscriptionStatus,
  subscriptionPlan,
  subscriptionEnd,
  cancelAtPeriodEnd,
  billingDisputeOpen,
  entitled,
  paidEntitled,
  roleEntitled = false,
  portalAction,
  now: nowProp,
}: BillingStatusPanelProps) {
  const now = nowProp ?? new Date();
  const pastDue = isPastDueStatus(subscriptionStatus);
  const futureEnd = hasFutureBillingDate(subscriptionEnd, now);
  const periodLabel = periodEndFieldLabel({
    subscriptionStatus,
    cancelAtPeriodEnd,
    paidEntitled,
    roleEntitled,
    subscriptionEnd,
    now,
  });

  const ordinaryCancelStillPaid =
    paidEntitled &&
    futureEnd &&
    !pastDue &&
    subscriptionStatus !== SubscriptionStatus.EXPIRED &&
    (subscriptionStatus === SubscriptionStatus.CANCELLED || cancelAtPeriodEnd);

  const showRenewal =
    subscriptionStatus === SubscriptionStatus.ACTIVE &&
    !cancelAtPeriodEnd &&
    futureEnd;

  const showAccessEnded =
    subscriptionStatus === SubscriptionStatus.EXPIRED && !entitled;

  return (
    <div className="mt-8 space-y-4">
      {pastDue ? (
        <div
          role="alert"
          className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-100"
        >
          <p className="font-semibold">Payment incomplete or past due</p>
          <p className="mt-1 text-red-100/90">
            Your subscription payment is incomplete or past due.
            {entitled
              ? " Update your payment method in the billing portal to keep Pro access."
              : " Update your payment method in the billing portal to restore Pro access."}
          </p>
          {portalAction ? <div className="mt-3">{portalAction}</div> : null}
        </div>
      ) : null}

      {ordinaryCancelStillPaid ? (
        <div
          role="status"
          className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-4 py-3 text-sm text-amber-100"
        >
          <p className="font-semibold">Cancels at period end</p>
          <p className="mt-1">
            {roleEntitled ? (
              <>
                Your paid subscription is set to cancel on{" "}
                {formatBillingDate(subscriptionEnd)}. Your account role keeps
                Pro access.
              </>
            ) : (
              <>
                Your subscription is set to cancel. You keep Pro access until{" "}
                {formatBillingDate(subscriptionEnd)}.
              </>
            )}
          </p>
        </div>
      ) : null}

      {showRenewal ? (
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

      {showAccessEnded ? (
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
          <dt className="text-gray-400">{periodLabel}</dt>
          <dd>{formatBillingDate(subscriptionEnd)}</dd>
        </div>
        {subscriptionStatus !== SubscriptionStatus.EXPIRED ? (
          <div className="flex justify-between gap-4">
            <dt className="text-gray-400">Cancel at period end</dt>
            <dd>{cancelAtPeriodEnd ? "Yes" : "No"}</dd>
          </div>
        ) : null}
        {billingDisputeOpen ? (
          <div className="flex justify-between gap-4 text-red-400">
            <dt>Dispute</dt>
            <dd>
              {roleEntitled
                ? "Billing dispute open"
                : "Open — Pro access revoked"}
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}
