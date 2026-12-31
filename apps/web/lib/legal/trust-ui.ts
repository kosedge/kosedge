/**
 * Shared trust-surface constants for legal pages, footer, age gate, and cookies.
 *
 * LEGAL_PAGE_STATUS / LEGAL_DRAFT_MARKER must stay in lockstep with the
 * on-page HTML comment. Copy on these surfaces is DRAFT until owner/counsel
 * sign-off — see docs/product/TRUST_PAGES_REVIEW_20261231.md.
 */

export const LEGAL_DRAFT_MARKER =
  "DRAFT – REQUIRES OWNER/COUNSEL REVIEW BEFORE LAUNCH";

/** Code-level status exported by every legal page. */
export const LEGAL_PAGE_STATUS = LEGAL_DRAFT_MARKER;

export const HELP_PHONE_LABEL = "1-800-GAMBLER";
export const HELP_PHONE_TEL = "tel:18004262537";
export const HELP_NCPG_URL = "https://www.ncpgambling.org";
export const SUPPORT_EMAIL = "support@kosedge.com";

export const ENTERTAINMENT_NOTICE =
  "For entertainment and informational purposes, not betting advice. No guarantees.";

export const AGE_REQUIREMENT_NOTICE = "You must be 21 or older to use KosEdge.";

export const AGE_GATE_STORAGE_KEY = "kosedge.age-gate.confirmed-21";
export const COOKIE_NOTICE_STORAGE_KEY = "kosedge.cookie-notice.acknowledged";

/**
 * Legal/help routes a visitor can read without confirming age.
 * Product surfaces (home, boards, pricing, Pro) stay gated.
 */
export const AGE_GATE_EXEMPT_PATHS = [
  "/terms",
  "/privacy",
  "/disclaimer",
  "/responsible-gaming",
  "/contact",
  "/support",
] as const;

export function isAgeGateExemptPath(pathname: string): boolean {
  const path = (pathname.split("?")[0] || "/").replace(/\/+$/, "") || "/";
  return AGE_GATE_EXEMPT_PATHS.some(
    (exempt) => path === exempt || path.startsWith(`${exempt}/`),
  );
}

export const TRUST_FOOTER_LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
  { href: "/faq", label: "FAQ" },
  { href: "/support", label: "Support" },
  { href: "/contact", label: "Contact" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/disclaimer", label: "Disclaimer" },
  { href: "/responsible-gaming", label: "Responsible Gaming" },
] as const;

/** Phrases these trust pages must never claim. */
export const FORBIDDEN_TRUST_CLAIM_PATTERNS = [
  /\bwin rate\b/i,
  /\bROI\b/,
  /\breturn on investment\b/i,
  /\bguaranteed (wins?|profit|returns?)\b/i,
  /\block of the (day|week)\b/i,
] as const;

/** Sportsbooks must not be named as partners on trust pages. */
export const FORBIDDEN_SPORTSBOOK_PARTNER_NAMES = [
  "DraftKings",
  "FanDuel",
  "BetMGM",
  "Caesars",
  "Bet365",
  "PointsBet",
] as const;
