/**
 * Integrated customer-journey register (landing → support).
 * Coverage is classified against tests on this branch. Do not duplicate
 * product features that already exist — wire them.
 */

export type JourneyCoverage =
  | "EXISTING AND VERIFIED"
  | "EXISTING BUT UNVERIFIED"
  | "MISSING"
  | "SUPERSEDED";

export type JourneyStepId =
  | "landing"
  | "pricing"
  | "faq"
  | "signup"
  | "signin"
  | "onboarding"
  | "pro-dashboard"
  | "account-settings"
  | "billing-cancel"
  | "support";

export type CustomerJourneyStep = {
  id: JourneyStepId;
  path: string;
  coverage: JourneyCoverage;
  tests: readonly string[];
  gap?: string;
};

export const PUBLIC_PRIMARY_NAV = [
  { href: "/insights", label: "Insights" },
  { href: "/about", label: "About" },
  { href: "/methodology", label: "Methodology" },
  { href: "/limitations", label: "Limitations" },
  { href: "/disclaimer", label: "Disclaimer" },
  { href: "/pricing", label: "Pricing" },
  { href: "/faq", label: "FAQ" },
  { href: "/support", label: "Support" },
] as const;

export const PUBLIC_AUTH_NAV = [
  { href: "/auth/signin", label: "Sign In" },
  { href: "/auth/signup", label: "Sign Up" },
] as const;

export const PUBLIC_MOBILE_NAV_LINKS = [
  ...PUBLIC_PRIMARY_NAV,
  ...PUBLIC_AUTH_NAV,
] as const;

/** Internal customer routes this PR must keep linked and live. */
export const CUSTOMER_JOURNEY_PATHS = [
  "/",
  "/pricing",
  "/faq",
  "/auth/signup",
  "/auth/signin",
  "/auth/forgot-password",
  "/pro/onboarding",
  "/pro",
  "/account",
  "/account/billing",
  "/support",
  "/contact",
] as const;

export const CUSTOMER_JOURNEY_STEPS: readonly CustomerJourneyStep[] = [
  {
    id: "landing",
    path: "/",
    coverage: "EXISTING AND VERIFIED",
    tests: [
      "e2e/smoke.spec.ts",
      "e2e/customer-journey.spec.ts",
      "__tests__/app/customer-journey.integration.test.tsx",
      "__tests__/app/subscriber-lifecycle.integration.test.tsx",
      "__tests__/components/legal/AgeGate.test.tsx",
    ],
  },
  {
    id: "pricing",
    path: "/pricing",
    coverage: "EXISTING AND VERIFIED",
    tests: [
      "e2e/paid-journey.spec.ts",
      "e2e/customer-journey.spec.ts",
      "__tests__/components/billing/ProPricing.journey.test.tsx",
      "__tests__/lib/config/pricing.test.ts",
    ],
  },
  {
    id: "faq",
    path: "/faq",
    coverage: "EXISTING AND VERIFIED",
    tests: [
      "__tests__/app/trust-pages.test.tsx",
      "e2e/customer-journey.spec.ts",
    ],
  },
  {
    id: "signup",
    path: "/auth/signup",
    coverage: "EXISTING AND VERIFIED",
    tests: [
      "__tests__/app/auth/signup-page.test.tsx",
      "__tests__/api/auth/register.test.ts",
      "e2e/paid-journey.spec.ts",
      "e2e/customer-journey.spec.ts",
    ],
  },
  {
    id: "signin",
    path: "/auth/signin",
    coverage: "EXISTING AND VERIFIED",
    tests: [
      "__tests__/lib/auth/credentials.test.ts",
      "__tests__/app/customer-journey.integration.test.tsx",
      "e2e/customer-journey.spec.ts",
    ],
  },
  {
    id: "onboarding",
    path: "/pro/onboarding",
    coverage: "EXISTING AND VERIFIED",
    tests: [
      "__tests__/components/pro/ProOnboardingFlow.test.tsx",
      "__tests__/app/pro-layout-access.test.ts",
    ],
  },
  {
    id: "pro-dashboard",
    path: "/pro",
    coverage: "EXISTING AND VERIFIED",
    tests: [
      "__tests__/components/pro/ProDashboardHome.test.tsx",
      "__tests__/lib/pro-home-route.test.ts",
      "__tests__/app/pro-layout-access.test.ts",
    ],
  },
  {
    id: "account-settings",
    path: "/account",
    coverage: "EXISTING AND VERIFIED",
    tests: [
      "__tests__/app/account-settings.test.tsx",
      "__tests__/api/account/data-request.test.ts",
      "__tests__/lib/auth/same-origin.test.ts",
      "__tests__/components/auth/UserMenu.test.tsx",
      "__tests__/app/subscriber-lifecycle.integration.test.tsx",
    ],
  },
  {
    id: "billing-cancel",
    path: "/account/billing",
    coverage: "EXISTING AND VERIFIED",
    tests: [
      "e2e/paid-journey.spec.ts",
      "__tests__/app/account-billing-unavailable.test.tsx",
      "__tests__/lib/billing/paid-journey.lifecycle.test.ts",
      "__tests__/components/billing/BillingStatusPanel.test.tsx",
      "__tests__/app/subscriber-lifecycle.integration.test.tsx",
    ],
    gap: "Live Stripe Checkout UI remains test.fixme (no paid API in CI). Owned by the Stripe job.",
  },
  {
    id: "support",
    path: "/support",
    coverage: "EXISTING AND VERIFIED",
    tests: [
      "__tests__/app/trust-pages.test.tsx",
      "e2e/customer-journey.spec.ts",
    ],
  },
] as const;

export const CUSTOMER_JOURNEY_GAPS: readonly {
  id: string;
  coverage: JourneyCoverage;
  note: string;
}[] = [
  {
    id: "stripe-checkout-live-ui",
    coverage: "EXISTING BUT UNVERIFIED",
    note: "Playwright test.fixme on live Checkout. Vitest covers mocked checkout start. Stripe webhooks/failed payments are another agent.",
  },
  {
    id: "cbb-nba-product-surfaces",
    coverage: "SUPERSEDED",
    note: "Out of scope. Another agent owns CBB/NBA product surfaces.",
  },
  {
    id: "authenticated-browser-session",
    coverage: "EXISTING BUT UNVERIFIED",
    note: "Playwright does not create accounts (no live DB). Signed-in free/Pro chrome is covered by Vitest with synthetic session fixtures.",
  },
  {
    id: "billing-migrations-local-postgres",
    coverage: "EXISTING BUT UNVERIFIED",
    note: "Owned by a parallel builder. This PR does not run or edit billing migrations.",
  },
  {
    id: "logging-change-757",
    coverage: "EXISTING BUT UNVERIFIED",
    note: "PR #757 is in review. Logging files are not edited here.",
  },
];
