import { describe, expect, it } from "vitest";
import {
  classifyCustomerKeiAvailability,
  classifyAllCustomerKeiAvailability,
  isSportAvailabilityProbeEnabled,
  CUSTOMER_KEI_BACKEND,
} from "@/lib/ops-dashboard/customer-kei-availability";

describe("isSportAvailabilityProbeEnabled", () => {
  it("is off by default", () => {
    expect(isSportAvailabilityProbeEnabled({})).toBe(false);
    expect(
      isSportAvailabilityProbeEnabled({ OPS_SPORT_AVAILABILITY_PROBES: "" }),
    ).toBe(false);
    expect(
      isSportAvailabilityProbeEnabled({
        OPS_SPORT_AVAILABILITY_PROBES: "false",
      }),
    ).toBe(false);
    expect(
      isSportAvailabilityProbeEnabled({ OPS_SPORT_AVAILABILITY_PROBES: "1" }),
    ).toBe(false);
  });

  it("is on only for exact true", () => {
    expect(
      isSportAvailabilityProbeEnabled({
        OPS_SPORT_AVAILABILITY_PROBES: "true",
      }),
    ).toBe(true);
    expect(
      isSportAvailabilityProbeEnabled({
        OPS_SPORT_AVAILABILITY_PROBES: " TRUE ",
      }),
    ).toBe(true);
  });
});

describe("classifyCustomerKeiAvailability", () => {
  it("never marks model-backed KEI ok while C10 holds, even with HTTP 200", () => {
    for (const sport of ["nba", "nhl", "mlb", "wnba"] as const) {
      const item = classifyCustomerKeiAvailability({
        sport,
        c10Holds: true,
        probesEnabled: true,
        probe: { reached: true, httpStatus: 200, bodyOk: true },
      });
      expect(item.state).toBe("offline-expected");
      expect(item.state).not.toBe("ok");
      expect(CUSTOMER_KEI_BACKEND[sport]).toBe("model-service");
    }
  });

  it("marks CBB file-backed independently of Railway", () => {
    const item = classifyCustomerKeiAvailability({
      sport: "ncaam",
      c10Holds: true,
      probesEnabled: false,
    });
    expect(item.state).toBe("ok");
    expect(item.detail).toMatch(/file-backed/i);
    expect(item.facts?.railwayBacked).toBe(false);
  });

  it("labels football Coming soon as a product hold, not an incident", () => {
    for (const sport of ["nfl", "cfb"] as const) {
      const item = classifyCustomerKeiAvailability({
        sport,
        c10Holds: true,
        probesEnabled: false,
      });
      expect(item.state).toBe("unknown");
      expect(item.detail).toMatch(/Coming soon/i);
      expect(item.detail).toMatch(/not an incident/i);
    }
  });

  it("stays unknown when C10 is cleared but probes are off", () => {
    const item = classifyCustomerKeiAvailability({
      sport: "nba",
      c10Holds: false,
      probesEnabled: false,
    });
    expect(item.state).toBe("unknown");
    expect(item.detail).toMatch(/probe off/i);
    expect(item.state).not.toBe("ok");
  });

  it("is ok after C10 clear only when a live probe returns 200", () => {
    const item = classifyCustomerKeiAvailability({
      sport: "nba",
      c10Holds: false,
      probesEnabled: true,
      probe: { reached: true, httpStatus: 200, bodyOk: true },
    });
    expect(item.state).toBe("ok");
  });

  it("is degraded after C10 clear when fair-lines is 503", () => {
    const item = classifyCustomerKeiAvailability({
      sport: "mlb",
      c10Holds: false,
      probesEnabled: true,
      probe: { reached: true, httpStatus: 503, bodyOk: false },
    });
    expect(item.state).toBe("degraded");
  });

  it("classifies every ops sport", () => {
    const items = classifyAllCustomerKeiAvailability({
      c10Holds: true,
      probesEnabled: false,
    });
    expect(items.map((i) => i.id)).toEqual([
      "customer-kei-nfl",
      "customer-kei-cfb",
      "customer-kei-mlb",
      "customer-kei-nba",
      "customer-kei-nhl",
      "customer-kei-wnba",
      "customer-kei-ncaam",
    ]);
  });
});
