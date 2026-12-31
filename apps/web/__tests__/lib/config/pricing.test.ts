import { describe, expect, it } from "vitest";
import {
  formatPlanPrice,
  MONTHLY_PLAN,
  PRICING_PLANS,
  WEEKLY_PLAN,
  YEARLY_PLAN,
} from "@/lib/config/pricing";

describe("pricing config (live display values)", () => {
  it("has free, weekly, monthly, and yearly plan cards", () => {
    expect(PRICING_PLANS.map((p) => p.id)).toEqual([
      "free",
      "weekly",
      "monthly",
      "yearly",
    ]);
  });

  it("keeps the public /pricing amounts in one source", () => {
    expect(formatPlanPrice(WEEKLY_PLAN)).toBe("$5.99");
    expect(WEEKLY_PLAN.cadence).toBe("per week");
    expect(formatPlanPrice(MONTHLY_PLAN)).toBe("$12.99");
    expect(MONTHLY_PLAN.cadence).toBe("per month");
    expect(formatPlanPrice(YEARLY_PLAN)).toBe("$116.91");
    expect(YEARLY_PLAN.cadence).toBe("per year");
    expect(PRICING_PLANS.find((p) => p.id === "free")?.price).toBe("$0");
  });
});
