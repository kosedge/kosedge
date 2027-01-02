import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import TermsPage from "@/app/terms/page";
import PrivacyPage from "@/app/privacy/page";
import DisclaimerPage from "@/app/disclaimer/page";
import ResponsibleGamingPage from "@/app/responsible-gaming/page";
import AboutPage from "@/app/about/page";
import FaqPage from "@/app/faq/page";
import ContactPage from "@/app/contact/page";
import SupportPage from "@/app/support/page";
import {
  ENTERTAINMENT_NOTICE,
  FORBIDDEN_SPORTSBOOK_PARTNER_NAMES,
  FORBIDDEN_TRUST_CLAIM_PATTERNS,
  HELP_NCPG_URL,
  HELP_PHONE_LABEL,
  HELP_PHONE_TEL,
  LEGAL_DRAFT_MARKER,
  LEGAL_PAGE_STATUS,
  TRUST_FOOTER_LINKS,
} from "@/lib/legal/trust-ui";

function assertNoForbiddenClaims(text: string) {
  for (const pattern of FORBIDDEN_TRUST_CLAIM_PATTERNS) {
    expect(text).not.toMatch(pattern);
  }
  for (const name of FORBIDDEN_SPORTSBOOK_PARTNER_NAMES) {
    expect(text).not.toContain(name);
  }
}

function assertFooterLinks(container: HTMLElement) {
  const nav = within(container).getByRole("navigation", { name: "Legal" });
  for (const link of TRUST_FOOTER_LINKS) {
    expect(within(nav).getByRole("link", { name: link.label })).toHaveAttribute(
      "href",
      link.href,
    );
  }
}

function assertDraftMarkers(container: HTMLElement) {
  expect(
    container
      .querySelector("[data-legal-status]")
      ?.getAttribute("data-legal-status"),
  ).toBe(LEGAL_PAGE_STATUS);
  const comment = within(container).getByTestId("legal-draft-html-comment");
  expect(comment.innerHTML).toContain(`<!-- ${LEGAL_DRAFT_MARKER} -->`);
  expect(within(container).getByTestId("legal-draft-banner")).toHaveTextContent(
    LEGAL_DRAFT_MARKER,
  );
}

function assertHelpAndAge(container: HTMLElement) {
  expect(container.textContent).toMatch(/21/);
  const help = within(container).getAllByRole("link", {
    name: HELP_PHONE_LABEL,
  });
  expect(help[0]).toHaveAttribute("href", HELP_PHONE_TEL);
  expect(container.textContent).toContain(ENTERTAINMENT_NOTICE);
}

describe("trust pages render and link", () => {
  it("terms: draft marker, 21+, 1-800-GAMBLER, footer, no forbidden claims", () => {
    const { container } = render(<TermsPage />);
    expect(
      screen.getByRole("heading", { name: "Terms of Service" }),
    ).toBeInTheDocument();
    assertDraftMarkers(container);
    assertHelpAndAge(container);
    assertFooterLinks(container);
    expect(
      screen.getByRole("link", { name: "Privacy Policy" }),
    ).toHaveAttribute("href", "/privacy");
    expect(
      screen.getAllByRole("link", { name: "Responsible Gaming" })[0],
    ).toHaveAttribute("href", "/responsible-gaming");
    assertNoForbiddenClaims(container.textContent || "");
  });

  it("privacy: draft marker, 21+, cookie notice mention, footer", () => {
    const { container } = render(<PrivacyPage />);
    expect(
      screen.getByRole("heading", { name: "Privacy Policy" }),
    ).toBeInTheDocument();
    assertDraftMarkers(container);
    expect(container.textContent).toMatch(/21/);
    expect(container.textContent).toMatch(/cookie notice/i);
    expect(screen.getAllByRole("link", { name: "Contact" })[0]).toHaveAttribute(
      "href",
      "/contact",
    );
    assertFooterLinks(container);
    assertNoForbiddenClaims(container.textContent || "");
  });

  it("disclaimer: draft marker, entertainment notice, RG link", () => {
    const { container } = render(<DisclaimerPage />);
    expect(
      screen.getByRole("heading", { name: "Disclaimer" }),
    ).toBeInTheDocument();
    assertDraftMarkers(container);
    assertHelpAndAge(container);
    expect(
      screen.getAllByRole("link", { name: "Responsible Gaming" })[0],
    ).toHaveAttribute("href", "/responsible-gaming");
    assertFooterLinks(container);
    assertNoForbiddenClaims(container.textContent || "");
  });

  it("responsible-gaming: 1-800-GAMBLER, 21+, not betting advice", () => {
    const { container } = render(<ResponsibleGamingPage />);
    expect(
      screen.getByRole("heading", { name: "Responsible Gaming" }),
    ).toBeInTheDocument();
    assertDraftMarkers(container);
    assertHelpAndAge(container);
    expect(container.textContent).toMatch(/not a sportsbook/i);
    assertFooterLinks(container);
    assertNoForbiddenClaims(container.textContent || "");
  });

  it("about: entertainment notice and trust links", () => {
    const { container } = render(<AboutPage />);
    expect(screen.getByRole("heading", { name: /About/ })).toBeInTheDocument();
    expect(container.textContent).toContain(ENTERTAINMENT_NOTICE);
    expect(screen.getAllByRole("link", { name: "Pricing" })[0]).toHaveAttribute(
      "href",
      "/pricing",
    );
    expect(screen.getAllByRole("link", { name: "FAQ" })[0]).toHaveAttribute(
      "href",
      "/faq",
    );
    assertFooterLinks(container);
    assertNoForbiddenClaims(container.textContent || "");
  });

  it("faq: answers plus links to pricing, contact, and responsible gaming", () => {
    const { container } = render(<FaqPage />);
    expect(screen.getByRole("heading", { name: "FAQ" })).toBeInTheDocument();
    expect(screen.getByText("How do I cancel?")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Pricing" })[0]).toHaveAttribute(
      "href",
      "/pricing",
    );
    expect(screen.getAllByRole("link", { name: "Contact" })[0]).toHaveAttribute(
      "href",
      "/contact",
    );
    expect(screen.getAllByRole("link", { name: "Support" })[0]).toHaveAttribute(
      "href",
      "/support",
    );
    expect(screen.getAllByRole("link", { name: "Billing" })[0]).toHaveAttribute(
      "href",
      "/account/billing",
    );
    expect(
      screen.getAllByRole("link", { name: "Responsible Gaming" })[0],
    ).toHaveAttribute("href", "/responsible-gaming");
    expect(
      screen.getAllByRole("link", { name: HELP_PHONE_LABEL })[0],
    ).toHaveAttribute("href", HELP_PHONE_TEL);
    assertFooterLinks(container);
    assertNoForbiddenClaims(container.textContent || "");
  });

  it("support: inbox, subject tags, Coming Soon, and 1-800-GAMBLER", () => {
    const { container } = render(<SupportPage />);
    expect(
      screen.getByRole("heading", { name: "Support" }),
    ).toBeInTheDocument();
    expect(container.textContent).toMatch(/Response times vary/i);
    expect(container.textContent).not.toMatch(/1 business day/i);
    expect(container.textContent).not.toMatch(/same calendar day/i);
    expect(container.textContent).not.toMatch(
      /We do not name sportsbooks as partners/i,
    );
    expect(container.textContent).not.toMatch(/Common questions/i);
    expect(
      screen.getByRole("link", { name: "support@kosedge.com" }),
    ).toHaveAttribute("href", "mailto:support@kosedge.com");
    expect(container.textContent).toContain("[BILLING]");
    expect(container.textContent).toContain("Coming Soon");
    expect(
      screen.getAllByRole("link", { name: HELP_PHONE_LABEL })[0],
    ).toHaveAttribute("href", HELP_PHONE_TEL);
    expect(
      screen.getAllByRole("link", { name: "ncpgambling.org" })[0],
    ).toHaveAttribute("href", HELP_NCPG_URL);
    assertFooterLinks(container);
    assertNoForbiddenClaims(container.textContent || "");
  });

  it("contact: support inbox, FAQ, and 1-800-GAMBLER", () => {
    const { container } = render(<ContactPage />);
    expect(
      screen.getByRole("heading", { name: "Contact" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "support@kosedge.com" }),
    ).toHaveAttribute("href", "mailto:support@kosedge.com");
    expect(screen.getAllByRole("link", { name: "FAQ" })[0]).toHaveAttribute(
      "href",
      "/faq",
    );
    expect(
      screen.getAllByRole("link", { name: HELP_PHONE_LABEL })[0],
    ).toHaveAttribute("href", HELP_PHONE_TEL);
    assertFooterLinks(container);
    assertNoForbiddenClaims(container.textContent || "");
  });
});
