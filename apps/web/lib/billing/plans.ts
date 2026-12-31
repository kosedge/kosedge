/**
 * Pro plan catalog. Stripe Price IDs come from STRIPE_PRICE_* env (owner D1).
 * Display labels are the currently published marketing copy, overridable via
 * KOS_PRO_DISPLAY_PRICE_* — UI only, never entitlement.
 */

export const PLAN_IDS = ["weekly", "monthly", "yearly"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export function isPlanId(value: unknown): value is PlanId {
  return (
    typeof value === "string" && (PLAN_IDS as readonly string[]).includes(value)
  );
}

const PRICE_ID_ENV: Record<PlanId, string> = {
  weekly: "STRIPE_PRICE_WEEKLY",
  monthly: "STRIPE_PRICE_MONTHLY",
  yearly: "STRIPE_PRICE_YEARLY",
};

const DISPLAY_ENV: Record<PlanId, string> = {
  weekly: "KOS_PRO_DISPLAY_PRICE_WEEKLY",
  monthly: "KOS_PRO_DISPLAY_PRICE_MONTHLY",
  yearly: "KOS_PRO_DISPLAY_PRICE_YEARLY",
};

function readEnv(name: string): string | undefined {
  const raw = process.env[name];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function getStripePriceId(plan: PlanId): string | undefined {
  return readEnv(PRICE_ID_ENV[plan]);
}

export function getPlanPriceEnvName(plan: PlanId): string {
  return PRICE_ID_ENV[plan];
}

export type PublicPlan = {
  id: PlanId;
  title: string;
  cadence: string;
  description: string;
  badge?: string;
  highlight?: boolean;
  /** UI label only. Never used for entitlement. */
  displayPrice: string;
  /** True when the matching STRIPE_PRICE_* env is set. */
  checkoutReady: boolean;
  priceEnvName: string;
};

const COPY: Record<
  PlanId,
  Omit<PublicPlan, "displayPrice" | "checkoutReady" | "priceEnvName">
> = {
  weekly: {
    id: "weekly",
    title: "Weekly",
    cadence: "per week",
    description: "Full Pro desk for a short look. Cancel anytime.",
    badge: "Check Us Out",
  },
  monthly: {
    id: "monthly",
    title: "Monthly",
    cadence: "per month",
    description: "Most popular for the ongoing season desk.",
    badge: "Most Popular",
    highlight: true,
  },
  yearly: {
    id: "yearly",
    title: "Yearly",
    cadence: "per year",
    description: "Best long-term rate for a full season process.",
    badge: "Best Value",
  },
};

/**
 * Published marketing labels as they render on /pricing today.
 * Not Stripe Price IDs. Owner D1 still chooses live SKUs.
 */
export const PUBLISHED_DISPLAY_PRICES: Record<PlanId, string> = {
  weekly: "$5.99",
  monthly: "$12.99",
  yearly: "$116.91",
};

export function getPublicPlans(): PublicPlan[] {
  return PLAN_IDS.map((id) => {
    const display = readEnv(DISPLAY_ENV[id]) ?? PUBLISHED_DISPLAY_PRICES[id];
    return {
      ...COPY[id],
      displayPrice: display,
      checkoutReady: Boolean(getStripePriceId(id)),
      priceEnvName: PRICE_ID_ENV[id],
    };
  });
}

export function getPublicPlan(id: PlanId): PublicPlan {
  const plans = getPublicPlans();
  const plan = plans.find((p) => p.id === id);
  if (!plan) {
    throw new Error(`Unknown plan id: ${id}`);
  }
  return plan;
}
