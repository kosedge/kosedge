import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProMobileNav from "@/components/pro/nav/ProMobileNav";
import { FOOTBALL_PUBLIC_NUMBERS_HEADING } from "@/lib/cfb-edge-board-public";
import { PRO_BILLING_HREF } from "@/lib/pro/billing-href";

describe("ProMobileNav", () => {
  it("opens an accessible drawer with sports and account links", async () => {
    const user = userEvent.setup();
    render(<ProMobileNav activeSport="nba" />);

    const openBtn = screen.getByRole("button", { name: "Open menu" });
    expect(openBtn).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("dialog", { name: "Pro menu" }),
    ).not.toBeInTheDocument();

    await user.click(openBtn);
    expect(screen.getByRole("button", { name: "Close menu" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    const dialog = screen.getByRole("dialog", { name: "Pro menu" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("link", { name: "Pro home" })).toHaveAttribute(
      "href",
      "/pro",
    );
    expect(screen.getByRole("link", { name: "Billing" })).toHaveAttribute(
      "href",
      PRO_BILLING_HREF,
    );
    expect(screen.getByRole("link", { name: "NBA" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("labels parked NFL and CFB sports Coming soon and does not treat NBA as parked", async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 375,
    });
    render(<ProMobileNav />);
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const nfl = screen.getByRole("link", {
      name: `NFL ${FOOTBALL_PUBLIC_NUMBERS_HEADING}`,
    });
    const cfb = screen.getByRole("link", {
      name: `CFB ${FOOTBALL_PUBLIC_NUMBERS_HEADING}`,
    });
    expect(nfl).toHaveAttribute("href", "/pro/nfl/overview");
    expect(cfb).toHaveAttribute("href", "/pro/cfb/overview");
    expect(screen.getByRole("link", { name: "NBA" })).toHaveAttribute(
      "href",
      "/pro/nba/overview",
    );
    expect(
      screen.queryByRole("link", {
        name: `NBA ${FOOTBALL_PUBLIC_NUMBERS_HEADING}`,
      }),
    ).not.toBeInTheDocument();
  });

  it("closes on Escape and restores focus to the menu button", async () => {
    const user = userEvent.setup();
    render(<ProMobileNav />);
    const openBtn = screen.getByRole("button", { name: "Open menu" });
    await user.click(openBtn);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(openBtn).toHaveFocus();
    });
  });
});
