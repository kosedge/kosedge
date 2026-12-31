import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = process.cwd();

function readRel(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}

describe("internal ops page contract", () => {
  it("gates staff, redirects anonymous, forbids non-staff, and noindexes", () => {
    const page = readRel("app/internal/ops/page.tsx");
    expect(page).toContain("getStaffAccessState");
    expect(page).toContain("redirect");
    expect(page).toContain("forbidden");
    expect(page).toContain("callbackUrl=/internal/ops");
    expect(page).not.toContain("MODEL_SERVICE_URL");
    expect(page).not.toContain("use client");

    const layout = readRel("app/internal/layout.tsx");
    expect(layout).toContain("index: false");
    expect(layout).toContain("follow: false");
    expect(layout).toContain('dynamic = "force-dynamic"');
  });

  it("does not call model-service from a client component", () => {
    const dash = readRel("components/ops/OpsDashboard.tsx");
    expect(dash).not.toContain("use client");
    expect(dash).not.toContain("MODEL_SERVICE_URL");
    expect(dash).not.toContain("fetch(");
  });

  it("gates billing reconciliation with the same staff auth", () => {
    const page = readRel("app/internal/ops/billing-reconciliation/page.tsx");
    expect(page).toContain("getStaffAccessState");
    expect(page).toContain("callbackUrl=/internal/ops/billing-reconciliation");
    expect(page).toContain("forbidden");
    expect(page).not.toContain("use client");
    expect(page).not.toContain("getStripe(");
    expect(page).toContain("loadOfflineStripeSubscriptions");
    expect(page).not.toMatch(/email:\s*true/);
  });

  it("keeps Coming Soon flags untouched", () => {
    const pub = readRel("lib/cfb-edge-board-public.ts");
    expect(pub).toContain("CFB_EDGE_BOARD_PUBLIC_ENABLED = false");
    expect(pub).toContain("NFL_EDGE_BOARD_PUBLIC_ENABLED = false");
  });

  it("applies noindex headers in the Next.js proxy for /internal", () => {
    const proxy = readRel("proxy.ts");
    expect(proxy).toContain("applyInternalOpsHeaders");
  });
});
