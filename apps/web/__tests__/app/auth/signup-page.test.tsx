import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { signIn } from "next-auth/react";
import SignUpPage from "@/app/auth/signup/page";

const accepted = {
  ok: true,
  message: "Check your email to continue.",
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

  it("shows check-your-email after a new-email 202 and does not auto sign-in", async () => {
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
      await screen.findByText("Check your email to continue."),
    ).toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("shows the same check-your-email state for an existing-email 202", async () => {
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
      await screen.findByText("Check your email to continue."),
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
    expect(screen.queryByText("Check your email to continue.")).toBeNull();
  });
});
