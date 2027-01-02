import type { MockedStripeSubscription } from "@/lib/billing/reconciliation";

/**
 * Offline Stripe snapshot for staff reconciliation.
 * Never calls Stripe's HTTP API.
 *
 * F8: this snapshot is test-filled only (`setOfflineStripeSubscriptionsForTests`).
 * Production/ops loads an empty list unless a test injects rows. Never live Stripe.
 */

let injected: MockedStripeSubscription[] | null = null;

export function setOfflineStripeSubscriptionsForTests(
  subscriptions: MockedStripeSubscription[] | null,
): void {
  injected = subscriptions;
}

export async function loadOfflineStripeSubscriptions(): Promise<
  MockedStripeSubscription[]
> {
  return injected ? injected.map((row) => ({ ...row })) : [];
}
