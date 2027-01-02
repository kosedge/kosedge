import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import SignInPage from "@/app/auth/signin/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("SignInPage text links", () => {
  it("gives forgot-password, sign-up, and home links a min-h-11 target", () => {
    render(<SignInPage />);
    expect(screen.getByRole("link", { name: "Forgot password?" })).toHaveClass(
      "min-h-11",
    );
    expect(screen.getByRole("link", { name: "Sign up" })).toHaveClass(
      "min-h-11",
    );
    expect(screen.getByRole("link", { name: /Back to home/i })).toHaveClass(
      "min-h-11",
    );
  });
});
