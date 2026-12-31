import { beforeEach, describe, expect, it } from "vitest";
import {
  DELETE_REAUTH_PER_IP,
  DELETE_REAUTH_PER_USER,
  resetDeleteReauthLimiterForTests,
  takeDeleteReauthAttempt,
} from "@/lib/auth/delete-reauth-limit";

describe("takeDeleteReauthAttempt", () => {
  beforeEach(() => {
    resetDeleteReauthLimiterForTests();
  });

  it("allows five attempts per user then rejects", () => {
    for (let i = 0; i < DELETE_REAUTH_PER_USER; i += 1) {
      expect(takeDeleteReauthAttempt("user-1", `ip-${i}`)).toBe(true);
    }
    expect(takeDeleteReauthAttempt("user-1", "ip-last")).toBe(false);
  });

  it("allows twenty attempts per IP then rejects", () => {
    for (let i = 0; i < DELETE_REAUTH_PER_IP; i += 1) {
      expect(takeDeleteReauthAttempt(`user-${i}`, "10.0.0.8")).toBe(true);
    }
    expect(takeDeleteReauthAttempt("user-other", "10.0.0.8")).toBe(false);
  });
});
