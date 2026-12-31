import { describe, expect, it } from "vitest";
import {
  applyInternalOpsHeaders,
  INTERNAL_OPS_ROBOTS,
  isInternalOpsPath,
} from "@/lib/ops-dashboard/headers";

describe("internal ops headers", () => {
  it("matches staff surfaces only", () => {
    expect(isInternalOpsPath("/internal/ops")).toBe(true);
    expect(isInternalOpsPath("/api/internal/ops")).toBe(true);
    expect(isInternalOpsPath("/internal/ops/billing-reconciliation")).toBe(
      true,
    );
    expect(isInternalOpsPath("/api/internal/ops/billing-reconciliation")).toBe(
      true,
    );
    expect(isInternalOpsPath("/pro/nfl/overview")).toBe(false);
    expect(isInternalOpsPath("/")).toBe(false);
  });

  it("sets noindex and no-store", () => {
    const headers = new Headers();
    applyInternalOpsHeaders(headers, "/internal/ops");
    expect(headers.get("X-Robots-Tag")).toBe(INTERNAL_OPS_ROBOTS);
    expect(headers.get("Cache-Control")).toMatch(/no-store/);
  });

  it("does not mutate unrelated paths", () => {
    const headers = new Headers();
    applyInternalOpsHeaders(headers, "/pricing");
    expect(headers.get("X-Robots-Tag")).toBeNull();
  });
});
