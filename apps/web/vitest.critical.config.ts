import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: [
      "__tests__/lib/config/env.test.ts",
      "__tests__/lib/security/rate-limit.test.ts",
      "__tests__/api/auth/register.test.ts",
      "__tests__/lib/edge-board-kei.test.ts",
      "__tests__/lib/billing/config.test.ts",
      "__tests__/lib/billing/paid-journey.lifecycle.test.ts",
      "__tests__/lib/billing/webhook-ordering.test.ts",
      "__tests__/api/internal/ops/billing-reconciliation.test.ts",
      "__tests__/lib/auth/staff.test.ts",
      "__tests__/lib/ops-dashboard/service-availability.test.ts",
      "__tests__/api/internal/ops.test.ts",
      "__tests__/app/customer-journey.integration.test.tsx",
      "__tests__/app/subscriber-lifecycle.integration.test.tsx",
      "__tests__/lib/auth/account-unavailable.test.ts",
      "__tests__/lib/auth/safe-callback-url.test.ts",
      "__tests__/lib/auth/same-origin.test.ts",
      "__tests__/lib/auth/delete-reauth-limit.test.ts",
      "__tests__/api/account/data-request.test.ts",
      "__tests__/api/auth/nextauth-route.test.ts",
      "__tests__/lib/logger.test.ts",
      "__tests__/lib/prisma-engine-log.test.ts",
      "__tests__/lib/db-database-url.test.ts",
      "__tests__/lib/sentry-scrub.test.ts",
      "__tests__/lib/sentry-wiring.test.ts",
      "__tests__/lib/auth/authjs-logger.test.ts",
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      include: [
        "lib/config/env.ts",
        "lib/security/rate-limit.ts",
        "lib/api/error-handler.ts",
        "app/api/auth/register/route.ts",
        "lib/edge-board-kei.ts",
        "lib/auth/staff.ts",
        "lib/ops-dashboard/service-availability.ts",
        "app/api/internal/ops/route.ts",
      ],
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 50,
        statements: 70,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./"),
      "#prisma": path.resolve(__dirname, "./src/generated/prisma"),
      // Next.js server boundary package is not installed for Vitest.
      "server-only": path.resolve(__dirname, "./test/stubs/server-only.ts"),
    },
  },
});
