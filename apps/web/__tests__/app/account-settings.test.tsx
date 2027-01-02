import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ACCOUNT_UNAVAILABLE_COPY } from "@/lib/auth/account-unavailable";
import AccountSettingsClient from "@/components/account/AccountSettingsClient";
import AccountUnavailableBanner from "@/components/account/AccountUnavailableBanner";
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

const { default: AccountSettingsPage } = await import("@/app/account/page");

describe("account settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends anonymous visitors to sign-in", async () => {
    authMock.mockResolvedValue(null);
    await expect(AccountSettingsPage()).rejects.toThrow(
      "NEXT_REDIRECT /auth/signin?callbackUrl=/account",
    );
  });

  it("shows a friendly fail-closed banner when the account DB is down", async () => {
    authMock.mockResolvedValue({
      user: { id: "user-1", email: "pat@example.com" },
    });
    findUniqueMock.mockRejectedValue(
      new Error("Can't reach database server at localhost:5432"),
    );
    const el = await AccountSettingsPage();
    render(el);
    expect(screen.getByTestId("account-unavailable")).toHaveTextContent(
      ACCOUNT_UNAVAILABLE_COPY,
    );
    expect(screen.getByTestId("account-email").textContent).not.toMatch(
      /pat@example.com/i,
    );
    expect(screen.getAllByRole("link", { name: "Support" })[0]).toHaveAttribute(
      "href",
      "/support",
    );
    expect(
      screen.getByRole("link", { name: /Billing & cancel/i }),
    ).toHaveAttribute("href", "/account/billing");
    expect(vi.mocked(logger.error).mock.calls.length).toBeGreaterThan(0);
    const dumped = JSON.stringify(vi.mocked(logger.error).mock.calls);
    expect(dumped).toContain("ACCOUNT_UNAVAILABLE");
    expect(dumped).toContain("account-settings");
    expect(dumped).not.toMatch(/pat@example.com|Can't reach|postgres/i);
  });

  it("rethrows non-database errors instead of showing the outage banner", async () => {
    authMock.mockResolvedValue({
      user: { id: "user-1", email: "pat@example.com" },
    });
    findUniqueMock.mockRejectedValue(new Error("write failed"));
    await expect(AccountSettingsPage()).rejects.toThrow("write failed");
    expect(logError).toHaveBeenCalled();
    const dumped = JSON.stringify(vi.mocked(logError).mock.calls);
    expect(dumped).not.toMatch(/pat@example.com/i);
  });

  it("records export without listing other accounts", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        message:
          "Export request received. Fulfillment is not implemented in this draft.",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<AccountSettingsClient />);
    await user.click(screen.getByRole("button", { name: /Request export/i }));
    expect(
      await screen.findByText(/Export request received/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/@example.com/)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/account/data-request",
      expect.objectContaining({
        method: "POST",
        credentials: "same-origin",
        body: JSON.stringify({ type: "export" }),
      }),
    );
    vi.unstubAllGlobals();
  });

  it("sends the password only on delete and still uses existing labels", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        message:
          "Delete request received. Fulfillment is not implemented in this draft.",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<AccountSettingsClient />);
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /Request delete/i }));
    expect(
      await screen.findByText(/Delete request received/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/account/data-request",
      expect.objectContaining({
        method: "POST",
        credentials: "same-origin",
        body: JSON.stringify({
          type: "delete",
          confirmPassword: "password123",
        }),
      }),
    );
    vi.unstubAllGlobals();
  });

  it("maps 503 on data-request to the unavailable copy", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({
          error: "DATABASE_URL is required at runtime for Prisma operations.",
        }),
      }),
    );
    render(<AccountSettingsClient />);
    await user.click(screen.getByRole("button", { name: /Request delete/i }));
    expect(
      await screen.findByText(ACCOUNT_UNAVAILABLE_COPY),
    ).toBeInTheDocument();
    expect(screen.queryByText(/DATABASE_URL/)).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("renders the shared unavailable banner copy", () => {
    render(<AccountUnavailableBanner />);
    expect(screen.getByTestId("account-unavailable")).toHaveTextContent(
      ACCOUNT_UNAVAILABLE_COPY,
    );
  });
});
