import type { ProAccessState } from "@/lib/auth/pro";
import type { InsightAudience } from "./types";

export function insightAudienceFromProState(
  state: ProAccessState,
): InsightAudience {
  if (state === "authorized") return "pro";
  if (state === "unauthenticated") return "anonymous";
  return "free";
}

export function canReadProInsightBody(audience: InsightAudience): boolean {
  return audience === "pro";
}
