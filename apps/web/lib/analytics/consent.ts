/**
 * Analytics consent (cookie notice choice).
 *
 * Google Analytics (GA4) and the custom funnel events load or queue only
 * after the visitor explicitly chooses Accept. Before any choice, and after
 * Decline, nothing is loaded or queued.
 *
 * The choice is stored in this browser's localStorage under
 * ANALYTICS_CONSENT_STORAGE_KEY ("granted" | "denied") and mirrored to the
 * existing `window.__keAnalyticsConsent` hook, which `maySendFunnelEvent`
 * reads. The older "kosedge.cookie-notice.acknowledged" flag only recorded
 * that the visitor saw the old OK notice, so it is NOT treated as consent.
 *
 * @see docs/product/MEASUREMENT_CONTRACT_20261231.md
 */

import { GA4_MEASUREMENT_ID } from "./ga4";

export type FunnelConsentDecision = "granted" | "denied" | "unset";
export type StoredAnalyticsConsent = "granted" | "denied";

export const ANALYTICS_CONSENT_STORAGE_KEY = "kosedge.analytics-consent";
/** Fired on window whenever the stored choice changes in this tab. */
export const ANALYTICS_CONSENT_EVENT = "kosedge-analytics-consent";
/** Fired on window when the visitor asks to change the choice (Cookie settings). */
export const ANALYTICS_CONSENT_SETTINGS_EVENT =
  "kosedge-analytics-consent-settings";

function isChoice(value: unknown): value is StoredAnalyticsConsent {
  return value === "granted" || value === "denied";
}

/** Stored choice in this browser, or "unset" when none / storage blocked. */
export function readStoredAnalyticsConsent(): FunnelConsentDecision {
  if (typeof window === "undefined") return "unset";
  try {
    const value = window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY);
    return isChoice(value) ? value : "unset";
  } catch {
    return "unset";
  }
}

/**
 * Effective decision. A stored choice wins. With no stored choice, an
 * explicit hook value is honored; otherwise "unset" (no analytics).
 */
export function readFunnelConsent(
  target: Pick<Window, "__keAnalyticsConsent"> | null | undefined,
): FunnelConsentDecision {
  if (!target) return "unset";
  const stored = readStoredAnalyticsConsent();
  if (stored !== "unset") return stored;
  const value = target.__keAnalyticsConsent;
  if (value === "granted" || value === "denied") return value;
  return "unset";
}

/** Only an explicit Accept ("granted") allows GA4 and funnel events. */
export function maySendFunnelEvent(
  target: Pick<Window, "__keAnalyticsConsent"> | null | undefined,
): boolean {
  return readFunnelConsent(target) === "granted";
}

export function hasAnalyticsConsent(): boolean {
  if (typeof window === "undefined") return false;
  return maySendFunnelEvent(window);
}

/**
 * GA4's documented opt-out switch: when window["ga-disable-<ID>"] is true,
 * gtag.js sends no hits. Used so a later Decline stops a tag that already
 * loaded on this page.
 */
function setGaDisableFlag(disabled: boolean): void {
  (window as unknown as Record<string, unknown>)[
    `ga-disable-${GA4_MEASUREMENT_ID}`
  ] = disabled;
}

/** Mirror the stored choice onto the hook. Unset leaves the hook denied. */
export function syncAnalyticsConsentHook(): FunnelConsentDecision {
  if (typeof window === "undefined") return "unset";
  const stored = readStoredAnalyticsConsent();
  window.__keAnalyticsConsent = stored === "granted" ? "granted" : "denied";
  setGaDisableFlag(!hasAnalyticsConsent());
  return stored;
}

/** Record Accept or Decline, mirror the hook, and notify listeners. */
export function setAnalyticsConsent(choice: StoredAnalyticsConsent): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, choice);
  } catch {
    // Storage blocked: keep the choice for this page only, via the hook.
  }
  window.__keAnalyticsConsent = choice;
  setGaDisableFlag(choice !== "granted");
  window.dispatchEvent(new Event(ANALYTICS_CONSENT_EVENT));
}

/** Ask the cookie notice to reopen so the visitor can change the choice. */
export function openAnalyticsConsentSettings(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(ANALYTICS_CONSENT_SETTINGS_EVENT));
}

/** Subscribe to choice changes (this tab and other tabs). */
export function subscribeAnalyticsConsent(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === ANALYTICS_CONSENT_STORAGE_KEY) {
      syncAnalyticsConsentHook();
      onChange();
    }
  };
  window.addEventListener(ANALYTICS_CONSENT_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(ANALYTICS_CONSENT_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
