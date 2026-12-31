/**
 * Combined subscriber journey register after RC #747 folded #754/#753/#756/#755.
 * Results are Vitest-classified. Live Stripe, live mail, and production DB stay skipped.
 */

export type LifecycleJourneyResult = "pass" | "fail" | "skipped";

export type SubscriberLifecycleJourney = {
  id: string;
  viewport: "desktop" | "mobile" | "both";
  result: LifecycleJourneyResult;
  tests?: readonly string[];
  note?: string;
};

export const SUBSCRIBER_LIFECYCLE_JOURNEYS: readonly SubscriberLifecycleJourney[] =
  [
    {
      id: "visitor-age-notice",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/components/legal/AgeGate.test.tsx",
        "e2e/customer-journey.spec.ts",
        "__tests__/app/subscriber-lifecycle.integration.test.tsx",
      ],
    },
    {
      id: "visitor-cookie-notice",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/components/legal/CookieNotice.test.tsx",
        "e2e/customer-journey.spec.ts",
        "__tests__/app/subscriber-lifecycle.integration.test.tsx",
      ],
    },
    {
      id: "visitor-pricing",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/lib/config/pricing.test.ts",
        "e2e/customer-journey.spec.ts",
        "__tests__/app/subscriber-lifecycle.integration.test.tsx",
      ],
    },
    {
      id: "signup",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/app/auth/signup-page.test.tsx",
        "__tests__/api/auth/register.test.ts",
        "e2e/customer-journey.spec.ts",
      ],
    },
    {
      id: "signin",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/lib/auth/credentials.test.ts",
        "e2e/customer-journey.spec.ts",
        "__tests__/app/customer-journey.integration.test.tsx",
      ],
    },
    {
      id: "free-account",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/app/market-calculator-access.test.ts",
        "__tests__/lib/auth/pro.test.ts",
        "__tests__/app/subscriber-lifecycle.integration.test.tsx",
      ],
    },
    {
      id: "pro-access",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/components/pro/ProDashboardHome.test.tsx",
        "__tests__/app/market-calculator-access.test.ts",
        "__tests__/lib/auth/pro.test.ts",
      ],
    },
    {
      id: "upgrade-live-stripe",
      viewport: "both",
      result: "skipped",
      tests: ["e2e/paid-journey.spec.ts"],
      note: "Live Stripe Checkout remains test.fixme. No paid API in this PR.",
    },
    {
      id: "cancel-account-screen",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/components/billing/BillingStatusPanel.test.tsx",
        "__tests__/app/subscriber-lifecycle.integration.test.tsx",
      ],
    },
    {
      id: "failed-payment-account-screen",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/components/billing/BillingStatusPanel.test.tsx",
        "__tests__/app/account-billing-unavailable.test.tsx",
        "__tests__/app/subscriber-lifecycle.integration.test.tsx",
      ],
    },
    {
      id: "sign-out",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/components/auth/UserMenu.test.tsx",
        "__tests__/app/subscriber-lifecycle.integration.test.tsx",
      ],
    },
    {
      id: "database-offline",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/app/account-settings.test.tsx",
        "__tests__/lib/auth/pro.test.ts",
        "__tests__/app/account-billing-unavailable.test.tsx",
      ],
    },
    {
      id: "model-service-offline",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/app/degraded-mode-customer-pages.test.tsx",
        "__tests__/app/subscriber-lifecycle.integration.test.tsx",
      ],
    },
    {
      id: "export-delete-csrf-reauth",
      viewport: "both",
      result: "pass",
      tests: [
        "__tests__/api/account/data-request.test.ts",
        "__tests__/lib/auth/same-origin.test.ts",
      ],
    },
    {
      id: "authenticated-browser-session",
      viewport: "both",
      result: "skipped",
      tests: ["e2e/customer-journey.spec.ts"],
      note: "Playwright does not create accounts. Signed-in chrome is Vitest fixtures.",
    },
    {
      id: "billing-migrations-local-postgres",
      viewport: "both",
      result: "skipped",
      note: "Owned by a parallel builder. Not touched.",
    },
    {
      id: "logging-change-757",
      viewport: "both",
      result: "skipped",
      note: "PR #757 is in review. Not touched.",
    },
  ];
