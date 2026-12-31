// apps/web/__tests__/components/auth/UserMenu.test.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import UserMenu from "@/components/auth/UserMenu";
import { useSession, signOut } from "next-auth/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";

vi.mock("next-auth/react", () => ({
  useSession: vi.fn(),
  signOut: vi.fn(),
  SessionProvider: ({ children }: { children: ReactNode }) => children,
}));

describe("UserMenu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should show sign in and sign up buttons when not authenticated", () => {
    vi.mocked(useSession).mockReturnValue({
      data: null,
      status: "unauthenticated",
    } as any);

    render(<UserMenu />);

    expect(screen.getByText("Sign In")).toBeInTheDocument();
    expect(screen.getByText("Sign Up")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign In" })).toHaveClass(
      "min-h-11",
    );
    expect(screen.getByRole("link", { name: "Sign Up" })).toHaveClass(
      "min-h-11",
    );
  });

  it("should show loading state while checking session", () => {
    vi.mocked(useSession).mockReturnValue({
      data: null,
      status: "loading",
    } as any);

    render(<UserMenu />);

    // Should show loading indicator (the rounded div)
    const loadingElement = document.querySelector(".animate-pulse");
    expect(loadingElement).toBeInTheDocument();
  });

  it("should show user menu when authenticated", () => {
    vi.mocked(useSession).mockReturnValue({
      data: {
        user: {
          id: "user-1",
          email: "test@example.com",
          name: "Test User",
          role: "USER",
        },
      },
      status: "authenticated",
    } as any);

    render(<UserMenu />);

    expect(screen.getByText("Test User")).toBeInTheDocument();
  });

  it("does not grant Pro from the session role on the client", async () => {
    vi.mocked(useSession).mockReturnValue({
      data: {
        user: {
          id: "user-1",
          email: "test@example.com",
          name: "Test User",
          role: "USER",
        },
      },
      status: "authenticated",
    } as any);

    const user = userEvent.setup();
    render(<UserMenu />);
    const menuButton = screen.getByText("Test User").closest("button");
    if (menuButton) await user.click(menuButton);

    expect(screen.getByText("Billing").closest("a")).toHaveAttribute(
      "href",
      "/account/billing",
    );
    expect(screen.queryByText("You are Pro")).not.toBeInTheDocument();
  });

  it("points Pro Dashboard at /pro", async () => {
    vi.mocked(useSession).mockReturnValue({
      data: {
        user: {
          id: "user-1",
          email: "test@example.com",
          name: "Test User",
          role: "USER",
        },
      },
      status: "authenticated",
    } as any);

    const user = userEvent.setup();
    render(<UserMenu />);
    const menuButton = screen.getByText("Test User").closest("button");
    expect(menuButton).toBeTruthy();
    await user.click(menuButton!);
    expect(
      screen.getByRole("menuitem", { name: "Pro Dashboard" }),
    ).toHaveAttribute("href", "/pro");
    expect(
      screen.getByRole("menuitem", { name: "Account Settings" }),
    ).toHaveAttribute("href", "/account");
    expect(screen.getByRole("menuitem", { name: "Support" })).toHaveAttribute(
      "href",
      "/support",
    );
  });

  it("should show user email when name is not available", () => {
    vi.mocked(useSession).mockReturnValue({
      data: {
        user: {
          id: "user-1",
          email: "test@example.com",
          name: null,
          role: "USER",
        },
      },
      status: "authenticated",
    } as any);

    render(<UserMenu />);

    expect(screen.getByText("test@example.com")).toBeInTheDocument();
  });

  it("should not crash avatar initial when name and email are missing", () => {
    vi.mocked(useSession).mockReturnValue({
      data: {
        user: {
          id: "user-1",
          email: undefined,
          name: "",
          role: "USER",
        },
      },
      status: "authenticated",
    } as any);

    render(<UserMenu />);
    expect(screen.getByText("?")).toBeInTheDocument();
  });

  it("should call signOut when sign out button is clicked", async () => {
    const mockSignOut = vi.fn();
    vi.mocked(signOut).mockImplementation(mockSignOut);

    vi.mocked(useSession).mockReturnValue({
      data: {
        user: {
          id: "user-1",
          email: "test@example.com",
          name: "Test User",
          role: "USER",
        },
      },
      status: "authenticated",
    } as any);

    const user = userEvent.setup();

    render(<UserMenu />);

    // Open the menu first
    const menuButton = screen.getByText("Test User").closest("button");
    if (menuButton) {
      await user.click(menuButton);
    }

    const signOutButton = screen.getByRole("menuitem", { name: "Sign Out" });
    await user.click(signOutButton);

    expect(mockSignOut).toHaveBeenCalledWith({ callbackUrl: "/" });
  });
});
