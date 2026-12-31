import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import SiteFooter from "@/components/layout/SiteFooter";
import {
  HELP_PHONE_LABEL,
  HELP_PHONE_TEL,
  TRUST_FOOTER_LINKS,
} from "@/lib/legal/trust-ui";

describe("SiteFooter", () => {
  it("renders links to every trust surface", () => {
    render(<SiteFooter />);
    for (const link of TRUST_FOOTER_LINKS) {
      const el = screen.getByRole("link", { name: link.label });
      expect(el).toHaveAttribute("href", link.href);
    }
  });

  it("shows 21+ and 1-800-GAMBLER", () => {
    render(<SiteFooter />);
    expect(screen.getByText(/21\+/)).toBeInTheDocument();
    const help = screen.getByRole("link", { name: HELP_PHONE_LABEL });
    expect(help).toHaveAttribute("href", HELP_PHONE_TEL);
  });
});
