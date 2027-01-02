import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { signIn } from "next-auth/react";
import SignUpPage from "@/app/auth/signup/page";
import { REGISTER_ACCEPTED_MESSAGE } from "@/lib/auth/register-contract";
import { ACCOUNT_UNAVAILABLE_COPY } from "@/lib/auth/account-unavailable";

const accepted = {
  ok: true,
  message: REGISTER_ACCEPTED_MESSAGE,
};

describe("SignUpPage", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(signIn).mockReset();
  });

  async function submitSignup() {
    const user = userEvent.setup();
    render(<SignUpPage />);
    await user.type(screen.getByLabelText(/^Email$/i), "test@example.com");
    await user.type(screen.getByLabelText(/^Password$/i), "password123");
    await user.click(screen.getByRole("button", { name: /sign up/i }));
  }

  it("shows the continue-to-sign-in copy after a new-email 202 and does not auto sign-in", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 202,
        json: async () => accepted,
      }),
    );

    await submitSignup();

    expect(
      await screen.findByText(REGISTER_ACCEPTED_MESSAGE),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /^sign in$/i }).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/check your email/i)).toBeNull();
    expect(screen.queryByText(/inbox/i)).toBeNull();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("shows the same continue-to-sign-in state for an existing-email 202", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 202,
        json: async () => accepted,
      }),
    );

    await submitSignup();

    expect(
      await screen.findByText(REGISTER_ACCEPTED_MESSAGE),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /sign up/i })).toBeNull();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("still shows Invalid input on 400", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ error: "Invalid input" }),
      }),
    );

    await submitSignup();

    expect(await screen.findByText("Invalid input")).toBeInTheDocument();
    expect(screen.queryByText(REGISTER_ACCEPTED_MESSAGE)).toBeNull();
  });

  it("shows a friendly unavailable message on 503 without leaking internals", async () => {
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

    await submitSignup();

    expect(
      await screen.findByText(ACCOUNT_UNAVAILABLE_COPY),
    ).toBeInTheDocument();
    expect(screen.queryByText(/DATABASE_URL/)).toBeNull();
  });
});
