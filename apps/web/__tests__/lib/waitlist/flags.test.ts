import { describe, it, expect, afterEach } from "vitest";
import {
  WAITLIST_CAPTURE_ENABLED,
  isWaitlistCaptureEnabled,
} from "@/lib/waitlist/flags";

describe("waitlist capture flag", () => {
  const prev = process.env.WAITLIST_CAPTURE_ENABLED;
  const prevPublic = process.env.NEXT_PUBLIC_WAITLIST_CAPTURE_ENABLED;

  afterEach(() => {
    if (prev === undefined) delete process.env.WAITLIST_CAPTURE_ENABLED;
    else process.env.WAITLIST_CAPTURE_ENABLED = prev;
    if (prevPublic === undefined) {
      delete process.env.NEXT_PUBLIC_WAITLIST_CAPTURE_ENABLED;
    } else {
      process.env.NEXT_PUBLIC_WAITLIST_CAPTURE_ENABLED = prevPublic;
    }
  });

  it("is hardcoded off", () => {
    expect(WAITLIST_CAPTURE_ENABLED).toBe(false);
  });

  it("stays off when env is unset", () => {
    delete process.env.WAITLIST_CAPTURE_ENABLED;
    expect(isWaitlistCaptureEnabled()).toBe(false);
  });

  it("stays off even when env is the exact string true (constant is the ship gate)", () => {
    process.env.WAITLIST_CAPTURE_ENABLED = "true";
    expect(isWaitlistCaptureEnabled()).toBe(false);
  });

  it("does not honor NEXT_PUBLIC_WAITLIST_CAPTURE_ENABLED", () => {
    process.env.NEXT_PUBLIC_WAITLIST_CAPTURE_ENABLED = "true";
    process.env.WAITLIST_CAPTURE_ENABLED = "true";
    expect(isWaitlistCaptureEnabled()).toBe(false);
  });

  it("rejects aliases that are not the exact true string", () => {
    for (const value of ["1", "yes", "on", "TRUE ", "false"]) {
      process.env.WAITLIST_CAPTURE_ENABLED = value;
      expect(isWaitlistCaptureEnabled()).toBe(false);
    }
  });
});
