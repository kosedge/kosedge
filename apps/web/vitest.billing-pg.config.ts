import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    fileParallelism: false,
    sequence: { concurrent: false },
    globalSetup: ["./__tests__/lib/billing/pg/global-setup.ts"],
    include: ["__tests__/lib/billing/pg/**/*.pg.test.ts"],
    exclude: ["node_modules", ".next", "dist", "build", "e2e/**"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./"),
      "#prisma": path.resolve(__dirname, "./src/generated/prisma"),
      "server-only": path.resolve(__dirname, "./test/stubs/server-only.ts"),
    },
  },
});
