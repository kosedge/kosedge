import "server-only";

import { BILLING_ENV } from "@/lib/billing/env-names";
import {
  PLAN_KEYS,
  type PlanKey,
  type PublicPlan,
} from "@/lib/billing/plan-types";

export { PLAN_KEYS, isPlanKey } from "@/lib/billing/plan-types";
export type { PlanKey, PublicPlan } from "@/lib/billing/plan-types";

const PLAN_COPY: Record<
  PlanKey,
  {
    title: string;
    cadence: string;
    description: string;
    highlight: boolean;
    badge: string | null;
    priceIdEnv: (typeof BILLING_ENV)[keyof typeof BILLING_ENV];
    displayEnv: (typeof BILLING_ENV)[keyof typeof BILLING_ENV];
  }
> = {
  weekly: {
    title: "Weekly",
    cadence: "per week",
    description: "Full Pro desk for a short look. Cancel anytime.",
    highlight: false,
    badge: "Check Us Out",
    priceIdEnv: BILLING_ENV.STRIPE_PRICE_ID_WEEKLY,
    displayEnv: BILLING_ENV.STRIPE_PRICE_DISPLAY_WEEKLY,
  },
  monthly: {
    title: "Monthly",
    cadence: "per month",
    description: "Most popular for the ongoing season desk.",
    highlight: true,
    badge: "Most Popular",
    priceIdEnv: BILLING_ENV.STRIPE_PRICE_ID_MONTHLY,
    displayEnv: BILLING_ENV.STRIPE_PRICE_DISPLAY_MONTHLY,
  },
  yearly: {
    title: "Yearly",
    cadence: "per year",
    description: "Best long-term rate for a full season process.",
    highlight: false,
    badge: "Best Value",
    priceIdEnv: BILLING_ENV.STRIPE_PRICE_ID_YEARLY,
    displayEnv: BILLING_ENV.STRIPE_PRICE_DISPLAY_YEARLY,
  },
};

function readOptionalEnv(name: string): string | null {
  const raw = process.env[name];
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getPlanCatalog(): PublicPlan[] {
  return PLAN_KEYS.map((key) => {
    const copy = PLAN_COPY[key];
    const stripePriceId = readOptionalEnv(copy.priceIdEnv);
    const displayPrice = readOptionalEnv(copy.displayEnv) ?? "—";
    return {
      key,
      title: copy.title,
      cadence: copy.cadence,
      description: copy.description,
      displayPrice,
      stripePriceId,
      configured: stripePriceId != null,
      highlight: copy.highlight,
      badge: copy.badge,
    };
  });
}

export function getConfiguredPlan(key: PlanKey): PublicPlan | null {
  const plan = getPlanCatalog().find((p) => p.key === key);
  if (!plan || !plan.configured || !plan.stripePriceId) return null;
  return plan;
}

export function planKeyFromStripePriceId(
  priceId: string | null,
): string | null {
  if (!priceId) return null;
  const match = getPlanCatalog().find((p) => p.stripePriceId === priceId);
  return match?.key ?? priceId;
}

/**
 * Grace days after invoice.payment_failed.
 * Unset → 3 (documented default until the owner picks).
 * Invalid / negative → 0 (fail closed: no extra grace).
 */
export function getGracePeriodDays(): number {
  const raw = readOptionalEnv(BILLING_ENV.STRIPE_GRACE_PERIOD_DAYS);
  if (raw == null) return 3;
  if (!/^\d+$/.test(raw)) return 0;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, 30);
}
