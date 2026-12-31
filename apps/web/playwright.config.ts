import { defineConfig, devices } from "@playwright/test";

const PORT = 3000;
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${PORT}`;

/** Skip 21+ / cookie chrome for product-journey specs. One spec opts out. */
const ACCEPTED_LEGAL_ORIGIN = {
  origin: BASE_URL,
  localStorage: [
    { name: "kosedge.age-gate.confirmed-21", value: "yes" },
    { name: "kosedge.cookie-notice.acknowledged", value: "yes" },
  ],
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    storageState: {
      cookies: [],
      origins: [ACCEPTED_LEGAL_ORIGIN],
    },
  },
  webServer: {
    command: "pnpm dev:local",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
