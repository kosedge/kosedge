import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PRO_BILLING_HREF } from "@/lib/pro/billing-href";

describe("PRO_BILLING_HREF", () => {
  it("points subscribers at /account/billing folded into the RC", () => {
    expect(PRO_BILLING_HREF).toBe("/account/billing");
    expect(PRO_BILLING_HREF).not.toBe("/pricing");
  });

  it("keeps pricing as the public catalog in the comment", () => {
    const src = readFileSync(
      path.join(process.cwd(), "lib/pro/billing-href.ts"),
      "utf8",
    );
    expect(src).toContain("/account/billing");
    expect(src).toContain("Pricing remains the public catalog");
    expect(src).toContain(
      "folded into the RC integration branch (#747); #722 itself remains an open",
    );
  });
});
