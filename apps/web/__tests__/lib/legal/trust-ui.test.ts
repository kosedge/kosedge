import { describe, expect, it } from "vitest";
import {
  AGE_GATE_EXEMPT_PATHS,
  isAgeGateExemptPath,
  LEGAL_DRAFT_MARKER,
  LEGAL_PAGE_STATUS,
  TRUST_FOOTER_LINKS,
} from "@/lib/legal/trust-ui";

describe("trust-ui", () => {
  it("keeps the draft marker exact", () => {
    expect(LEGAL_DRAFT_MARKER).toBe(
      "DRAFT – REQUIRES OWNER/COUNSEL REVIEW BEFORE LAUNCH",
    );
    expect(LEGAL_PAGE_STATUS).toBe(LEGAL_DRAFT_MARKER);
  });

  it("lists every required footer destination", () => {
    const hrefs = TRUST_FOOTER_LINKS.map((l) => l.href);
    expect(hrefs).toEqual(
      expect.arrayContaining([
        "/pricing",
        "/about",
        "/faq",
        "/support",
        "/contact",
        "/terms",
        "/privacy",
        "/disclaimer",
        "/responsible-gaming",
      ]),
    );
  });

  it("exempts legal and contact routes from the age gate", () => {
    for (const path of AGE_GATE_EXEMPT_PATHS) {
      expect(isAgeGateExemptPath(path)).toBe(true);
    }
    expect(isAgeGateExemptPath("/terms?from=footer")).toBe(true);
    expect(isAgeGateExemptPath("/")).toBe(false);
    expect(isAgeGateExemptPath("/pricing")).toBe(false);
    expect(isAgeGateExemptPath("/about")).toBe(false);
  });
});
