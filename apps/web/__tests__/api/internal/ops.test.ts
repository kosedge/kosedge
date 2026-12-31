import { beforeEach, describe, expect, it, vi } from "vitest";

const getStaffAccessState = vi.fn();
const assembleOpsSnapshot = vi.fn();

vi.mock("@/lib/auth/staff", () => ({
  getStaffAccessState,
}));

vi.mock("@/lib/ops-dashboard/snapshot", () => ({
  assembleOpsSnapshot,
}));

const { GET } = await import("@/app/api/internal/ops/route");

describe("GET /api/internal/ops", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    assembleOpsSnapshot.mockResolvedValue({
      generatedAt: "2026-12-31T00:00:00.000Z",
      c10Containment: true,
      panels: [],
    });
  });

  it("returns 401 for anonymous callers", async () => {
    getStaffAccessState.mockResolvedValue("unauthenticated");
    const res = await GET();
    expect(res.status).toBe(401);
    expect(res.headers.get("X-Robots-Tag")).toMatch(/noindex/);
    expect(res.headers.get("Cache-Control")).toMatch(/no-store/);
    expect(assembleOpsSnapshot).not.toHaveBeenCalled();
    const body = await res.json();
    expect(body.error).toBe("Unauthorized");
  });

  it("returns 403 for Pro non-staff", async () => {
    getStaffAccessState.mockResolvedValue("forbidden");
    const res = await GET();
    expect(res.status).toBe(403);
    expect(assembleOpsSnapshot).not.toHaveBeenCalled();
    const body = await res.json();
    expect(body.error).toBe("Forbidden");
  });

  it("returns 200 for staff", async () => {
    getStaffAccessState.mockResolvedValue("authorized");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(assembleOpsSnapshot).toHaveBeenCalledOnce();
    const body = await res.json();
    expect(body.c10Containment).toBe(true);
    expect(res.headers.get("X-Robots-Tag")).toMatch(/noindex/);
  });
});
