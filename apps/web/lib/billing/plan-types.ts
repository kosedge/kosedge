export const PLAN_KEYS = ["weekly", "monthly", "yearly"] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];

export type PublicPlan = {
  key: PlanKey;
  title: string;
  cadence: string;
  description: string;
  /** Display string from env; "—" when the owner has not set a display price. */
  displayPrice: string;
  stripePriceId: string | null;
  configured: boolean;
  highlight: boolean;
  badge: string | null;
};

export function isPlanKey(value: string): value is PlanKey {
  return (PLAN_KEYS as readonly string[]).includes(value);
}
