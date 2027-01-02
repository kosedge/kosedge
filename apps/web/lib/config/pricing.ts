/**
 * Display-only subscription plan config.
 *
 * LIVE DISPLAY VALUES on /pricing today (not owner-approved):
 * Free $0, Weekly $5.99, Monthly $12.99, Yearly $116.91.
 * These strings must stay in this file so the public page does not drift.
 * OWNER DECISION — see docs/product/TRUST_PAGES_REVIEW_20261231.md.
 *
 * No Stripe price IDs, no checkout, no live payment-provider calls.
 */

export type PricingPlanId = "free" | "weekly" | "monthly" | "yearly";

export type PricingPlan = {
  id: PricingPlanId;
  title: string;
  /** Display list price currently shown on /pricing. */
  price: string;
  cadence: string;
  blurb: string;
  highlight?: boolean;
  badge?: string;
  cta: string;
};

export const FREE_PLAN: PricingPlan = {
  id: "free",
  title: "Free",
  price: "$0",
  cadence: "",
  blurb:
    "Public Edge Board, odds comparison, free Insights Doctrine, and limited weekly notes. No card required.",
  badge: "Start Here",
  cta: "Go to Hub",
};

export const WEEKLY_PLAN: PricingPlan = {
  id: "weekly",
  title: "Weekly",
  price: "$5.99",
  cadence: "per week",
  blurb: "Pro access for a short look. Cancel anytime.",
  badge: "Check Us Out",
  cta: "Explore Pro",
};

export const MONTHLY_PLAN: PricingPlan = {
  id: "monthly",
  title: "Monthly",
  price: "$12.99",
  cadence: "per month",
  blurb: "Monthly Pro access.",
  highlight: true,
  badge: "Most Popular",
  cta: "Explore Pro",
};

export const YEARLY_PLAN: PricingPlan = {
  id: "yearly",
  title: "Yearly",
  price: "$116.91",
  cadence: "per year",
  blurb: "Best long-term rate for a full season process.",
  badge: "Best Value",
  cta: "Explore Pro",
};

export const PRICING_PLANS: readonly PricingPlan[] = [
  FREE_PLAN,
  WEEKLY_PLAN,
  MONTHLY_PLAN,
  YEARLY_PLAN,
];

export const FREE_PLAN_FEATURES = [
  "Multi-sport Edge Board (public slate)",
  "Odds comparison",
  "Insights Doctrine (house rules)",
  "Limited weekly Insights teasers",
  "About / Methodology / public hub access",
] as const;

export const PRO_PLAN_FEATURES = [
  "Educational odds calculator for spread, total, and moneyline; remembers your last inputs in this browser",
  "Billing and account pages, including subscription status",
  "Insights summaries and the Insights Doctrine",
  "Edge boards and sport hubs that are published today (some show sample or pending data)",
  "Model transparency page",
] as const;

export function formatPlanPrice(plan: PricingPlan): string {
  return plan.price;
}
