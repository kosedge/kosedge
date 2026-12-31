import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Pro home route", () => {
  it("renders the dashboard instead of redirecting to NFL overview", () => {
    const src = readFileSync(
      path.join(process.cwd(), "app/(pro)/pro/page.tsx"),
      "utf8",
    );
    expect(src).toContain("ProDashboardHome");
    expect(src).not.toContain('redirect("/pro/nfl/overview")');
  });

  it("aliases /pro/dashboard to the same home", () => {
    const src = readFileSync(
      path.join(process.cwd(), "app/(pro)/pro/dashboard/page.tsx"),
      "utf8",
    );
    expect(src).toContain('from "../page"');
  });

  it("locks /pro as the permanent dashboard (CoS 2026-12-31)", () => {
    const src = readFileSync(
      path.join(process.cwd(), "app/(pro)/pro/page.tsx"),
      "utf8",
    );
    expect(src).toContain("Permanent Pro home");
    expect(src).toContain("do not restore the NFL overview");
  });
});
