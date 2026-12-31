import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CookieNotice from "@/components/legal/CookieNotice";
import {
  AGE_GATE_STORAGE_KEY,
  COOKIE_NOTICE_STORAGE_KEY,
} from "@/lib/legal/trust-ui";

describe("CookieNotice", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("stays hidden while the age gate would be up", async () => {
    const { container } = render(<CookieNotice pathname="/" />);
    await waitFor(() => {
      expect(container.querySelector("[data-testid=cookie-notice]")).toBeNull();
    });
  });

  it("shows on legal pages and links to privacy", async () => {
    render(<CookieNotice pathname="/privacy" />);
    expect(await screen.findByTestId("cookie-notice")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /privacy policy/i }),
    ).toHaveAttribute("href", "/privacy");
  });

  it("dismisses after OK and records acknowledgement", async () => {
    window.localStorage.setItem(AGE_GATE_STORAGE_KEY, "yes");
    const user = userEvent.setup();
    render(<CookieNotice pathname="/" />);
    await screen.findByTestId("cookie-notice");
    await user.click(screen.getByRole("button", { name: "OK" }));
    await waitFor(() => {
      expect(screen.queryByTestId("cookie-notice")).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem(COOKIE_NOTICE_STORAGE_KEY)).toBe("yes");
  });
});
