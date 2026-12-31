/**
 * Single GA4 measurement ID. Do not add a second gtag, GA4 property, or GTM
 * container. Funnel events in `events.ts` fire on this same tag.
 *
 * @see docs/product/MEASUREMENT_CONTRACT_20261231.md
 */
export const GA4_MEASUREMENT_ID = "G-W8W90FWPT7" as const;

export type AnalyticsConsentState = "granted" | "denied";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
    /**
     * Privacy-review hook. Unset means current always-on GA4 (no CMP).
     * Set to "denied" to suppress custom funnel events without removing the tag.
     */
    __keAnalyticsConsent?: AnalyticsConsentState;
  }
}
