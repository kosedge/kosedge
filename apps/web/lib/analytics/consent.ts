/**
 * Consent gate for custom funnel events (privacy-review note).
 *
 * Current production: a single GA4 tag loads in root layout with no CMP.
 * Custom events follow that default: send unless explicitly denied.
 *
 * Owner decision for privacy review (not implemented in this brief):
 * EEA/UK paid acquisition should add Consent Mode v2 with analytics_storage
 * denied until granted. This helper already honors `window.__keAnalyticsConsent`
 * so a CMP can suppress funnel events without a second tag.
 *
 * @see docs/product/MEASUREMENT_CONTRACT_20261231.md
 */

export type FunnelConsentDecision = "granted" | "denied" | "unset";

export function readFunnelConsent(
  target: Pick<Window, "__keAnalyticsConsent"> | null | undefined,
): FunnelConsentDecision {
  if (!target) return "unset";
  const value = target.__keAnalyticsConsent;
  if (value === "granted" || value === "denied") return value;
  return "unset";
}

/** Unset follows today's always-on GA4. Denied blocks custom funnel events. */
export function maySendFunnelEvent(
  target: Pick<Window, "__keAnalyticsConsent"> | null | undefined,
): boolean {
  return readFunnelConsent(target) !== "denied";
}
