import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = process.cwd();

function readRel(rel: string): string {
  return readFileSync(path.join(webRoot, rel), "utf8");
}

describe("waitlist is not in public navigation", () => {
  it("does not link waitlist from SiteHeader, SiteFooter, or the home nav", () => {
    const header = readRel("components/layout/SiteHeader.tsx");
    const footer = readRel("components/layout/SiteFooter.tsx");
    const home = readRel("app/page.tsx");

    for (const source of [header, footer, home]) {
      expect(source.toLowerCase()).not.toMatch(/waitlist/);
      expect(source).not.toMatch(/WaitlistCaptureForm/);
      expect(source).not.toMatch("/api/waitlist");
    }
  });

  it("does not add a public /waitlist page in this draft", () => {
    const appDir = readRel("app/page.tsx");
    expect(appDir).not.toMatch('href="/waitlist"');
  });
});
