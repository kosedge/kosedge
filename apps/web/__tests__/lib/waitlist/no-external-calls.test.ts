import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const waitlistDir = path.join(process.cwd(), "lib/waitlist");
const apiDir = path.join(process.cwd(), "app/api/waitlist");

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return [full];
  });
}

describe("waitlist draft has no production IO", () => {
  it("does not import prisma, redis, stripe, or email SDKs", () => {
    const files = [...walk(waitlistDir), ...walk(apiDir)];
    expect(files.length).toBeGreaterThan(0);
    const banned =
      /from ["'](?:@?\/lib\/db|#prisma|ioredis|@\/lib\/cache\/redis|nodemailer|@sendgrid|resend|stripe|@stripe)/;
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(banned);
      expect(source, file).not.toMatch(/DATABASE_URL/);
      expect(source, file).not.toMatch(/prisma\./);
    }
  });
});
