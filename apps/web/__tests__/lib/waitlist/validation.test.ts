import { describe, it, expect } from "vitest";
import {
  isHoneypotFilled,
  parseWaitlistConfirm,
  parseWaitlistJoin,
} from "@/lib/waitlist/validation";

const validJoin = {
  email: "Founder@KosEdge.com",
  consent: true,
};

describe("waitlist validation", () => {
  it("accepts a valid join payload and lowercases email", () => {
    const parsed = parseWaitlistJoin(validJoin);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.email).toBe("founder@kosedge.com");
      expect(parsed.data.foundingMemberInterest).toBe(false);
      expect(parsed.data.consent).toBe(true);
    }
  });

  it("rejects missing email", () => {
    const parsed = parseWaitlistJoin({ consent: true });
    expect(parsed.ok).toBe(false);
  });

  it("rejects invalid email", () => {
    const parsed = parseWaitlistJoin({ email: "not-an-email", consent: true });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.issues.some((issue) => issue.path.includes("email"))).toBe(
        true,
      );
    }
  });

  it("rejects missing consent", () => {
    const parsed = parseWaitlistJoin({ email: "a@b.co" });
    expect(parsed.ok).toBe(false);
  });

  it("rejects consent false", () => {
    const parsed = parseWaitlistJoin({ email: "a@b.co", consent: false });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(
        parsed.issues.some((issue) =>
          issue.message.includes("Consent is required"),
        ),
      ).toBe(true);
    }
  });

  it("rejects overlong name", () => {
    const parsed = parseWaitlistJoin({
      ...validJoin,
      name: "x".repeat(101),
    });
    expect(parsed.ok).toBe(false);
  });

  it("treats a filled company field as a honeypot", () => {
    expect(isHoneypotFilled({ ...validJoin, company: "bot corp" })).toBe(true);
    expect(isHoneypotFilled({ ...validJoin, company: "   " })).toBe(false);
    expect(isHoneypotFilled(validJoin)).toBe(false);
  });

  it("accepts a hex confirmation token", () => {
    const parsed = parseWaitlistConfirm({ token: "ab".repeat(16) });
    expect(parsed.ok).toBe(true);
  });

  it("rejects a short or non-hex confirmation token", () => {
    expect(parseWaitlistConfirm({ token: "short" }).ok).toBe(false);
    expect(parseWaitlistConfirm({ token: "zzzzzzzzzzzzzzzz" }).ok).toBe(false);
    expect(parseWaitlistConfirm({}).ok).toBe(false);
  });
});
