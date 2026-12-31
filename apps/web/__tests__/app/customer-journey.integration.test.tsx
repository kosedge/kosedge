import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";
import UserMenu from "@/components/auth/UserMenu";
import ProMobileNav from "@/components/pro/nav/ProMobileNav";
import ProDashboardHome from "@/components/pro/dashboard/ProDashboardHome";
import { FOOTBALL_PUBLIC_NUMBERS_HEADING } from "@/lib/cfb-edge-board-public";
import FaqPage from "@/app/faq/page";
import SupportPage from "@/app/support/page";
import { useSession } from "next-auth/react";
import { getAllSportBoardStatuses } from "@/lib/pro/board-status";
import { PRO_BILLING_HREF } from "@/lib/pro/billing-href";
import {
  CUSTOMER_JOURNEY_GAPS,
  CUSTOMER_JOURNEY_PATHS,
  CUSTOMER_JOURNEY_STEPS,
  PUBLIC_MOBILE_NAV_LINKS,
  PUBLIC_PRIMARY_NAV,
} from "@/lib/customer-journey";

const webRoot = path.join(__dirname, "../..");

function pageFileFor(routePath: string): string {
  if (routePath === "/") return "app/page.tsx";
  if (routePath === "/pro") return "app/(pro)/pro/page.tsx";
  if (routePath === "/pro/onboarding") {
    return "app/(pro)/pro/onboarding/page.tsx";
  }
  return `app${routePath}/page.tsx`;
}

describe("customer journey register", () => {
  it("gives every step a passing test or a documented gap", () => {
    for (const step of CUSTOMER_JOURNEY_STEPS) {
      expect(step.tests.length).toBeGreaterThan(0);
      expect(["EXISTING AND VERIFIED", "EXISTING BUT UNVERIFIED"]).toContain(
        step.coverage,
      );
      expect(CUSTOMER_JOURNEY_PATHS).toContain(step.path);
    }
    expect(CUSTOMER_JOURNEY_GAPS.length).toBeGreaterThan(0);
    for (const gap of CUSTOMER_JOURNEY_GAPS) {
      expect(gap.note.length).toBeGreaterThan(10);
    }
  });

  it("has a page file for every customer route", () => {
    for (const routePath of CUSTOMER_JOURNEY_PATHS) {
      const rel = pageFileFor(routePath);
      expect(existsSync(path.join(webRoot, rel)), rel).toBe(true);
    }
  });
});

describe("public chrome links the journey", () => {
  it("SiteHeader exposes pricing, FAQ, support, Pro, and a mobile menu", async () => {
    const user = userEvent.setup();
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: "Pro" })).toHaveAttribute(
      "href",
      "/pro",
    );
    for (const link of PUBLIC_PRIMARY_NAV) {
      expect(
        screen.getAllByRole("link", { name: link.label })[0],
      ).toHaveAttribute("href", link.href);
    }
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = screen.getByRole("dialog", { name: "Menu" });
    expect(dialog).toBeInTheDocument();
    for (const link of PUBLIC_MOBILE_NAV_LINKS) {
      expect(
        screen.getAllByRole("link", { name: link.label })[0],
      ).toHaveAttribute("href", link.href);
    }
  });

  it("footer includes support and pricing", () => {
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "Support" })).toHaveAttribute(
      "href",
      "/support",
    );
    expect(screen.getByRole("link", { name: "Pricing" })).toHaveAttribute(
      "href",
      "/pricing",
    );
    expect(screen.getByRole("link", { name: "FAQ" })).toHaveAttribute(
      "href",
      "/faq",
    );
  });

  it("anonymous UserMenu points at sign-in and sign-up", () => {
    vi.mocked(useSession).mockReturnValue({
      data: null,
      status: "unauthenticated",
    } as never);
    render(<UserMenu />);
    expect(screen.getByRole("link", { name: "Sign In" })).toHaveAttribute(
      "href",
      "/auth/signin",
    );
    expect(screen.getByRole("link", { name: "Sign Up" })).toHaveAttribute(
      "href",
      "/auth/signup",
    );
    expect(screen.getByRole("link", { name: "Sign In" })).toHaveClass(
      "min-h-11",
    );
    expect(screen.getByRole("link", { name: "Sign Up" })).toHaveClass(
      "min-h-11",
    );
  });

  it("Pro mobile sports nav marks NFL and CFB Coming soon at 375px", async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 375,
    });
    render(<ProMobileNav />);
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    expect(
      screen.getByRole("link", {
        name: `NFL ${FOOTBALL_PUBLIC_NUMBERS_HEADING}`,
      }),
    ).toHaveAttribute("href", "/pro/nfl/overview");
    expect(
      screen.getByRole("link", {
        name: `CFB ${FOOTBALL_PUBLIC_NUMBERS_HEADING}`,
      }),
    ).toHaveAttribute("href", "/pro/cfb/overview");
  });

  it("FAQ and Support stay internally linked", () => {
    const { unmount } = render(<FaqPage />);
    expect(screen.getByRole("heading", { name: "FAQ" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Billing" })[0]).toHaveAttribute(
      "href",
      "/account/billing",
    );
    unmount();
    render(<SupportPage />);
    expect(
      screen.getByRole("heading", { name: "Support" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "support@kosedge.com" }),
    ).toHaveAttribute("href", "mailto:support@kosedge.com");
  });
});

describe("Pro desk after login", () => {
  it("dashboard account row uses billing, account settings, and support", () => {
    render(
      <ProDashboardHome
        preferences={null}
        insights={[]}
        boards={getAllSportBoardStatuses()}
      />,
    );
    expect(
      screen.getByRole("link", { name: /Billing & plan/i }),
    ).toHaveAttribute("href", PRO_BILLING_HREF);
    expect(
      screen.getByRole("link", { name: /Account settings/i }),
    ).toHaveAttribute("href", "/account");
    expect(screen.getByRole("link", { name: "Support" })).toHaveAttribute(
      "href",
      "/support",
    );
    expect(PRO_BILLING_HREF).toBe("/account/billing");
  });
});

describe("homepage Pro CTA is the dashboard, not NFL overview", () => {
  it("does not send the gold Pro button to /pro/nfl/overview", () => {
    const src = readFileSync(path.join(webRoot, "app/page.tsx"), "utf8");
    expect(src).not.toContain('href="/pro/nfl/overview"');
    expect(src).toContain('href="/pro"');
  });
});
