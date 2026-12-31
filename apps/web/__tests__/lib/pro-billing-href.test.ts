import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PRO_BILLING_HREF } from "@/lib/pro/billing-href";

describe("PRO_BILLING_HREF", () => {
  it("stays on /pricing until #722 merges", () => {
    expect(PRO_BILLING_HREF).toBe("/pricing");
    expect(PRO_BILLING_HREF).not.toBe("/account/billing");
  });

  it("documents the #722 retarget TODO", () => {
    const src = readFileSync(
      path.join(process.cwd(), "lib/pro/billing-href.ts"),
      "utf8",
    );
    expect(src).toContain("TODO(#722)");
    expect(src).toContain("/account/billing");
  });
});
