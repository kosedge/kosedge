import type { MockedStripeSubscription } from "@/lib/billing/reconciliation";

/**
 * Offline Stripe snapshot for staff reconciliation.
 * Never calls Stripe's HTTP API. Tests inject a mocked list.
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
