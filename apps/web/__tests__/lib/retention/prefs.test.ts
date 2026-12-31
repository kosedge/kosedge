import { describe, expect, it } from "vitest";
import { RetentionValidationError } from "@/lib/retention/errors";
import { validatePrefsPatch } from "@/lib/retention/prefs";

describe("validatePrefsPatch", () => {
  it("accepts a valid UserRetentionPrefs patch", () => {
    const patch = validatePrefsPatch({
      timezone: "America/Los_Angeles",
      weeklyDigestDay: "friday",
      weeklyDigestHour: 6,
      defaultSportKey: "cfb",
      alertNewInsights: false,
    });
    expect(patch.timezone).toBe("America/Los_Angeles");
    expect(patch.weeklyDigestDay).toBe("friday");
    expect(patch.defaultSportKey).toBe("cfb");
  });

  it("rejects unknown timezones and hours", () => {
    expect(() => validatePrefsPatch({ timezone: "Not/AZone" })).toThrow(
      RetentionValidationError,
    );
    expect(() => validatePrefsPatch({ weeklyDigestHour: 24 })).toThrow(
      RetentionValidationError,
    );
  });
});
