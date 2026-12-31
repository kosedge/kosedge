import { describe, it, expect } from "vitest";
import { MemoryWaitlistStore } from "@/lib/waitlist/store";
import { NoopWaitlistMailer } from "@/lib/waitlist/mailer";
import { confirmWaitlist, joinWaitlist } from "@/lib/waitlist/service";
import { hashWaitlistToken } from "@/lib/waitlist/tokens";
import { parseWaitlistJoin } from "@/lib/waitlist/validation";

function parsedJoin(overrides: Record<string, unknown> = {}) {
  const parsed = parseWaitlistJoin({
    email: "member@example.com",
    consent: true,
    ...overrides,
  });
  if (!parsed.ok) throw new Error("fixture must parse");
  return parsed.data;
}

describe("waitlist store and double opt-in", () => {
  it("stores pending entries in memory only", async () => {
    const store = new MemoryWaitlistStore();
    const mailer = new NoopWaitlistMailer();
    await joinWaitlist(parsedJoin({ foundingMemberInterest: true }), {
      store,
      mailer,
      tokenGenerator: () => "aa".repeat(16),
      idGenerator: () => "id-1",
      now: () => new Date("2026-12-31T00:00:00.000Z"),
    });

    const row = await store.findByEmail("member@example.com");
    expect(row).not.toBeNull();
    expect(row?.status).toBe("pending");
    expect(row?.foundingMemberInterest).toBe(true);
    expect(row?.confirmationTokenHash).toBe(hashWaitlistToken("aa".repeat(16)));
    expect(mailer.intents()).toHaveLength(1);
    expect(mailer.intents()[0]?.toHash).not.toContain("@");
  });

  it("does not write honeypot submissions", async () => {
    const store = new MemoryWaitlistStore();
    await joinWaitlist(parsedJoin({ company: "spam" }), { store });
    expect(store.size()).toBe(0);
  });

  it("does not enumerate duplicate emails", async () => {
    const store = new MemoryWaitlistStore();
    const first = await joinWaitlist(parsedJoin(), { store });
    const second = await joinWaitlist(parsedJoin(), { store });
    expect(first.message).toBe(second.message);
    expect(store.size()).toBe(1);
  });

  it("confirms a pending entry with the raw token and never stores the raw token", async () => {
    const store = new MemoryWaitlistStore();
    const token = "bb".repeat(16);
    await joinWaitlist(parsedJoin(), {
      store,
      tokenGenerator: () => token,
    });
    const before = await store.findByEmail("member@example.com");
    expect(JSON.stringify(before)).not.toContain(token);

    const result = await confirmWaitlist(token, { store });
    expect(result.ok).toBe(true);
    const after = await store.findByEmail("member@example.com");
    expect(after?.status).toBe("confirmed");
    expect(after?.confirmedAt).toBeTruthy();
  });

  it("rejects an unknown token", async () => {
    const store = new MemoryWaitlistStore();
    const result = await confirmWaitlist("cc".repeat(16), { store });
    expect(result.ok).toBe(false);
  });
});
