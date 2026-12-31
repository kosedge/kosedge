/**
 * T8 — INTERNAL override needs ADMIN session + server env.
 * Subscriber sessions never receive the QA path.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

const {
  isFootballInternalQaAllowed,
  evaluateNflSubscriberForecastReleaseForRequest,
  evaluateCfbSubscriberForecastReleaseForRequest,
} = await import("@/lib/football-internal-qa");
const {
  evaluateNflSubscriberForecastRelease,
  isNflEdgeBoardCustomerEnabled,
  isCfbEdgeBoardCustomerEnabled,
} = await import("@/lib/cfb-edge-board-public");

describe("football INTERNAL QA override", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.NFL_EDGE_BOARD_INTERNAL;
    delete process.env.CFB_EDGE_BOARD_INTERNAL;
    delete process.env.NEXT_PUBLIC_NFL_EDGE_BOARD_INTERNAL;
    delete process.env.NEXT_PUBLIC_CFB_EDGE_BOARD_INTERNAL;
  });

  afterEach(() => {
    delete process.env.NFL_EDGE_BOARD_INTERNAL;
    delete process.env.CFB_EDGE_BOARD_INTERNAL;
    delete process.env.NEXT_PUBLIC_NFL_EDGE_BOARD_INTERNAL;
    delete process.env.NEXT_PUBLIC_CFB_EDGE_BOARD_INTERNAL;
  });

  it("env alone does not allow NFL or CFB QA paint", async () => {
    process.env.NFL_EDGE_BOARD_INTERNAL = "1";
    process.env.CFB_EDGE_BOARD_INTERNAL = "1";
    authMock.mockResolvedValue(null);
    expect(await isFootballInternalQaAllowed("nfl")).toBe(false);
    expect(await isFootballInternalQaAllowed("cfb")).toBe(false);
    expect(isNflEdgeBoardCustomerEnabled()).toBe(false);
    expect(isCfbEdgeBoardCustomerEnabled()).toBe(false);
  });

  it("NEXT_PUBLIC INTERNAL never arms the server QA env", async () => {
    process.env.NEXT_PUBLIC_NFL_EDGE_BOARD_INTERNAL = "1";
    process.env.NEXT_PUBLIC_CFB_EDGE_BOARD_INTERNAL = "1";
    authMock.mockResolvedValue({ user: { id: "admin-1" } });
    findUniqueMock.mockResolvedValue({ role: UserRole.ADMIN });
    expect(await isFootballInternalQaAllowed("nfl")).toBe(false);
    expect(await isFootballInternalQaAllowed("cfb")).toBe(false);
  });

  it("PRO subscriber + env is not QA", async () => {
    process.env.NFL_EDGE_BOARD_INTERNAL = "1";
    authMock.mockResolvedValue({ user: { id: "pro-1" } });
    findUniqueMock.mockResolvedValue({ role: UserRole.PRO });
    expect(await isFootballInternalQaAllowed("nfl")).toBe(false);
    const paint = await evaluateNflSubscriberForecastReleaseForRequest();
    expect(paint.allowed).toBe(false);
    expect(paint.reason).toBe("public_flag_off");
  });

  it("USER + env is not QA", async () => {
    process.env.NFL_EDGE_BOARD_INTERNAL = "1";
    authMock.mockResolvedValue({ user: { id: "u1" } });
    findUniqueMock.mockResolvedValue({ role: UserRole.USER });
    expect(await isFootballInternalQaAllowed("nfl")).toBe(false);
  });

  it("ADMIN + NFL env allows QA override with cert 0", async () => {
    process.env.NFL_EDGE_BOARD_INTERNAL = "1";
    authMock.mockResolvedValue({ user: { id: "admin-1" } });
    findUniqueMock.mockResolvedValue({ role: UserRole.ADMIN });
    expect(await isFootballInternalQaAllowed("nfl")).toBe(true);
    const paint = await evaluateNflSubscriberForecastReleaseForRequest();
    expect(paint.allowed).toBe(true);
    expect(paint.reason).toBe("internal_qa_override");
    expect(paint.cert).toBe(0);
    expect(isNflEdgeBoardCustomerEnabled()).toBe(false);
  });

  it("ADMIN + CFB env allows QA override with cert 0", async () => {
    process.env.CFB_EDGE_BOARD_INTERNAL = "1";
    authMock.mockResolvedValue({ user: { id: "admin-1" } });
    findUniqueMock.mockResolvedValue({ role: UserRole.ADMIN });
    expect(await isFootballInternalQaAllowed("cfb")).toBe(true);
    const paint = await evaluateCfbSubscriberForecastReleaseForRequest();
    expect(paint.allowed).toBe(true);
    expect(paint.reason).toBe("internal_qa_override");
    expect(paint.cert).toBe(0);
    expect(isCfbEdgeBoardCustomerEnabled()).toBe(false);
  });

  it("ADMIN without env is not QA", async () => {
    authMock.mockResolvedValue({ user: { id: "admin-1" } });
    findUniqueMock.mockResolvedValue({ role: UserRole.ADMIN });
    expect(await isFootballInternalQaAllowed("nfl")).toBe(false);
    expect(await isFootballInternalQaAllowed("cfb")).toBe(false);
  });

  it("explicit internalOverride still works only when the caller passes true", () => {
    process.env.NFL_EDGE_BOARD_INTERNAL = "1";
    expect(
      evaluateNflSubscriberForecastRelease({ internalOverride: false }).allowed,
    ).toBe(false);
    expect(
      evaluateNflSubscriberForecastRelease({ internalOverride: true }).allowed,
    ).toBe(true);
  });
});
