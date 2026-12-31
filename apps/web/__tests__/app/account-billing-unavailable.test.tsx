import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ACCOUNT_UNAVAILABLE_COPY } from "@/lib/auth/account-unavailable";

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
  });
});
