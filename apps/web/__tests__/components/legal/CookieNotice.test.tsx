import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CookieNotice from "@/components/legal/CookieNotice";
import CookieSettingsButton from "@/components/legal/CookieSettingsButton";
import {
  AGE_GATE_STORAGE_KEY,
  COOKIE_NOTICE_STORAGE_KEY,
} from "@/lib/legal/trust-ui";
import { ANALYTICS_CONSENT_STORAGE_KEY } from "@/lib/analytics/consent";

describe("CookieNotice", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete window.__keAnalyticsConsent;
  });

  it("stays hidden while the age gate would be up", async () => {
    const { container } = render(<CookieNotice pathname="/" />);
    await waitFor(() => {
      expect(container.querySelector("[data-testid=cookie-notice]")).toBeNull();
    });
  });

  it("shows on legal pages, links to privacy, and offers Accept and Decline", async () => {
    render(<CookieNotice pathname="/privacy" />);
    expect(await screen.findByTestId("cookie-notice")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /privacy policy/i }),
    ).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "OK" }),
    ).not.toBeInTheDocument();
  });

  it("gives Accept and Decline equal prominence (same classes)", async () => {
    render(<CookieNotice pathname="/privacy" />);
    await screen.findByTestId("cookie-notice");
    const accept = screen.getByRole("button", { name: "Accept" });
    const decline = screen.getByRole("button", { name: "Decline" });
    expect(decline.className).toBe(accept.className);
  });

  it("Accept records granted consent and hides the notice", async () => {
    window.localStorage.setItem(AGE_GATE_STORAGE_KEY, "yes");
    const user = userEvent.setup();
    render(<CookieNotice pathname="/" />);
    await screen.findByTestId("cookie-notice");
    await user.click(screen.getByRole("button", { name: "Accept" }));
    await waitFor(() => {
      expect(screen.queryByTestId("cookie-notice")).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY)).toBe(
      "granted",
    );
    expect(window.__keAnalyticsConsent).toBe("granted");
  });

  it("Decline records denied consent, hides the notice, and stays declined on remount", async () => {
    window.localStorage.setItem(AGE_GATE_STORAGE_KEY, "yes");
    const user = userEvent.setup();
    const first = render(<CookieNotice pathname="/" />);
    await screen.findByTestId("cookie-notice");
    await user.click(screen.getByRole("button", { name: "Decline" }));
    await waitFor(() => {
      expect(screen.queryByTestId("cookie-notice")).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY)).toBe(
      "denied",
    );
    expect(window.__keAnalyticsConsent).toBe("denied");
    first.unmount();

    const { container } = render(<CookieNotice pathname="/" />);
    await waitFor(() => {
      expect(container.querySelector("[data-testid=cookie-notice]")).toBeNull();
    });
  });

  it("does not treat the old OK acknowledgement as analytics consent", async () => {
    window.localStorage.setItem(AGE_GATE_STORAGE_KEY, "yes");
    window.localStorage.setItem(COOKIE_NOTICE_STORAGE_KEY, "yes");
    render(<CookieNotice pathname="/" />);
    expect(await screen.findByTestId("cookie-notice")).toBeInTheDocument();
  });

  it("Cookie settings reopens the notice so the choice can be changed", async () => {
    window.localStorage.setItem(AGE_GATE_STORAGE_KEY, "yes");
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, "granted");
    const user = userEvent.setup();
    render(
      <>
        <CookieNotice pathname="/" />
        <CookieSettingsButton />
      </>,
    );
    await waitFor(() => {
      expect(screen.queryByTestId("cookie-notice")).not.toBeInTheDocument();
    });
    await user.click(screen.getByTestId("cookie-settings"));
    await screen.findByTestId("cookie-notice");
    expect(screen.getByTestId("cookie-notice-current")).toHaveTextContent(
      "Current choice: Accepted.",
    );
    await user.click(screen.getByRole("button", { name: "Decline" }));
    await waitFor(() => {
      expect(screen.queryByTestId("cookie-notice")).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY)).toBe(
      "denied",
    );
    expect(window.__keAnalyticsConsent).toBe("denied");
  });
});
