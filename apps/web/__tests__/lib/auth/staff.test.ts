import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import { UserRole } from "#prisma";

const authMock = vi.fn();
const findUniqueMock = vi.fn();

vi.mock("@/lib/auth", () => ({
  auth: authMock,
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findUnique: findUniqueMock,
    },
  },
}));

const { getStaffAccessState, isStaffRole } = await import("@/lib/auth/staff");

describe("isStaffRole", () => {
  it("is true only for ADMIN", () => {
    expect(isStaffRole(UserRole.ADMIN)).toBe(true);
    expect(isStaffRole(UserRole.PRO)).toBe(false);
    expect(isStaffRole(UserRole.USER)).toBe(false);
    expect(isStaffRole(null)).toBe(false);
    expect(isStaffRole(undefined)).toBe(false);
    expect(isStaffRole("STAFF")).toBe(false);
  });
});

describe("getStaffAccessState", () => {
  const originalPreview = process.env.OPEN_ACCESS_PREVIEW;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.OPEN_ACCESS_PREVIEW;
  });

  afterAll(() => {
    if (originalPreview === undefined) delete process.env.OPEN_ACCESS_PREVIEW;
    else process.env.OPEN_ACCESS_PREVIEW = originalPreview;
  });

  it("returns unauthenticated when there is no session", async () => {
    authMock.mockResolvedValue(null);
    expect(await getStaffAccessState()).toBe("unauthenticated");
    expect(findUniqueMock).not.toHaveBeenCalled();
  });

  it("returns unauthenticated when the session has no user id", async () => {
    authMock.mockResolvedValue({ user: {} });
    expect(await getStaffAccessState()).toBe("unauthenticated");
  });

  it("returns forbidden for a signed-in USER (non-staff)", async () => {
    authMock.mockResolvedValue({ user: { id: "u1" } });
    findUniqueMock.mockResolvedValue({ role: UserRole.USER });
    expect(await getStaffAccessState()).toBe("forbidden");
  });

  it("returns forbidden for a Pro non-staff user", async () => {
    authMock.mockResolvedValue({ user: { id: "pro-1" } });
    findUniqueMock.mockResolvedValue({ role: UserRole.PRO });
    expect(await getStaffAccessState()).toBe("forbidden");
  });

  it("returns authorized for ADMIN staff", async () => {
    authMock.mockResolvedValue({ user: { id: "admin-1" } });
    findUniqueMock.mockResolvedValue({ role: UserRole.ADMIN });
    expect(await getStaffAccessState()).toBe("authorized");
  });

  it("returns forbidden when the user row is missing", async () => {
    authMock.mockResolvedValue({ user: { id: "ghost" } });
    findUniqueMock.mockResolvedValue(null);
    expect(await getStaffAccessState()).toBe("forbidden");
  });

  it("fails closed to forbidden on DB errors", async () => {
    authMock.mockResolvedValue({ user: { id: "u1" } });
    findUniqueMock.mockRejectedValue(new Error("db down"));
    expect(await getStaffAccessState()).toBe("forbidden");
  });

  it("OPEN_ACCESS_PREVIEW does not grant staff access to anonymous or Pro", async () => {
    process.env.OPEN_ACCESS_PREVIEW = "true";
    authMock.mockResolvedValue(null);
    expect(await getStaffAccessState()).toBe("unauthenticated");

    authMock.mockResolvedValue({ user: { id: "pro-1" } });
    findUniqueMock.mockResolvedValue({ role: UserRole.PRO });
    expect(await getStaffAccessState()).toBe("forbidden");
  });
});
