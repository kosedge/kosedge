import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ACCOUNT_UNAVAILABLE_COPY } from "@/lib/auth/account-unavailable";
import { logError, logger } from "@/lib/logger";

const authMock = vi.fn();
const findUniqueMock = vi.fn();
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`);
});

vi.mock("@/lib/auth", () => ({
  auth: () => authMock(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findUnique: (...args: unknown[]) => findUniqueMock(...args),
    },
  },
}));

vi.mock("next/navigation", async () => {
  const actual =
    await vi.importActual<typeof import("next/navigation")>("next/navigation");
  return {
    ...actual,
    redirect: (url: string) => redirect(url),
  };
});

vi.mock("@/lib/logger", () => ({
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
  logError: vi.fn(),
  logInfo: vi.fn(),
  logWarn: vi.fn(),
  logDebug: vi.fn(),
  errorFieldsForLog: vi.fn(),
}));

const { default: AccountBillingPage } =
  await import("@/app/account/billing/page");

describe("account billing fail-closed", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects anonymous visitors to sign-in", async () => {
    authMock.mockResolvedValue(null);
    await expect(
      AccountBillingPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow(
      "NEXT_REDIRECT /auth/signin?callbackUrl=/account/billing",
    );
  });

  it("shows a friendly message and no account fields when the DB is down", async () => {
    authMock.mockResolvedValue({
      user: { id: "user-1", email: "pat@example.com" },
    });
    findUniqueMock.mockRejectedValue({
      code: "P1001",
      message: "Can't reach database server at localhost:5432",
    });
    const el = await AccountBillingPage({
      searchParams: Promise.resolve({}),
    });
    const { container } = render(el);
    expect(screen.getByTestId("account-unavailable")).toHaveTextContent(
      ACCOUNT_UNAVAILABLE_COPY,
    );
    expect(container.textContent).not.toMatch(/pat@example.com/i);
    expect(container.textContent).not.toMatch(/P1001|postgres/i);
    expect(screen.queryByText("Access")).not.toBeInTheDocument();
    expect(vi.mocked(logger.error).mock.calls.length).toBeGreaterThan(0);
    const dumped = JSON.stringify(vi.mocked(logger.error).mock.calls);
    expect(dumped).toContain("ACCOUNT_UNAVAILABLE");
    expect(dumped).toContain("account-billing");
    expect(dumped).not.toMatch(/pat@example.com|Can't reach|postgres/i);
  });

  it("rethrows non-database errors instead of showing the outage banner", async () => {
    authMock.mockResolvedValue({
      user: { id: "user-1", email: "pat@example.com" },
    });
    findUniqueMock.mockRejectedValue(new Error("write failed"));
    await expect(
      AccountBillingPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("write failed");
    expect(logError).toHaveBeenCalled();
    const dumped = JSON.stringify(vi.mocked(logError).mock.calls);
    expect(dumped).not.toMatch(/pat@example.com/i);
  });

  it("does not show grace dates when the paid row is past due", async () => {
    authMock.mockResolvedValue({
      user: { id: "user-1", email: "pat@example.com" },
    });
    findUniqueMock.mockResolvedValue({
      email: "pat@example.com",
      role: "USER",
      subscriptionStatus: "PAST_DUE",
      subscriptionPlan: "monthly",
      subscriptionEnd: new Date("2030-01-01T00:00:00.000Z"),
      graceUntil: new Date("2027-01-03T00:00:00.000Z"),
      billingDisputeOpen: false,
      cancelAtPeriodEnd: false,
      stripeCustomerId: "cus_1",
    });
    const el = await AccountBillingPage({
      searchParams: Promise.resolve({}),
    });
    const { container } = render(el);
    expect(container.textContent).not.toMatch(/grace/i);
    expect(container.textContent).not.toContain("2027-01-03");
    expect(
      screen.getByText("Payment incomplete or past due"),
    ).toBeInTheDocument();
  });
});
