import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import DeferredGoogleAnalytics from "@/lib/analytics/DeferredGoogleAnalytics";
import { FunnelPageView } from "@/lib/analytics/FunnelPageView";
import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  hasAnalyticsConsent,
  maySendFunnelEvent,
  openAnalyticsConsentSettings,
  readFunnelConsent,
  readStoredAnalyticsConsent,
  setAnalyticsConsent,
  syncAnalyticsConsentHook,
  ANALYTICS_CONSENT_SETTINGS_EVENT,
} from "@/lib/analytics/consent";
import { trackFunnelEvent } from "@/lib/analytics/events";

const GA_DISABLE = "ga-disable-G-W8W90FWPT7";

function gaScripts() {
  return Array.from(document.querySelectorAll("script")).filter((s) =>
    (s.getAttribute("src") || "").includes("googletagmanager.com/gtag/js"),
  );
}

describe("analytics consent storage and hook", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete window.__keAnalyticsConsent;
    delete (window as unknown as Record<string, unknown>)[GA_DISABLE];
  });

  it("is unset with no choice, and unset does not allow analytics", () => {
    expect(readStoredAnalyticsConsent()).toBe("unset");
    expect(readFunnelConsent(window)).toBe("unset");
    expect(maySendFunnelEvent(window)).toBe(false);
    expect(hasAnalyticsConsent()).toBe(false);
  });

  it("stores Accept as granted and mirrors the hook", () => {
    setAnalyticsConsent("granted");
    expect(window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY)).toBe(
      "granted",
    );
    expect(window.__keAnalyticsConsent).toBe("granted");
    expect(maySendFunnelEvent(window)).toBe(true);
    expect((window as unknown as Record<string, unknown>)[GA_DISABLE]).toBe(
      false,
    );
  });

  it("stores Decline as denied, mirrors the hook, and sets the GA disable flag", () => {
    setAnalyticsConsent("denied");
    expect(window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY)).toBe(
      "denied",
    );
    expect(window.__keAnalyticsConsent).toBe("denied");
    expect(maySendFunnelEvent(window)).toBe(false);
    expect((window as unknown as Record<string, unknown>)[GA_DISABLE]).toBe(
      true,
    );
  });

  it("stored Decline wins over a stale granted hook", () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, "denied");
    window.__keAnalyticsConsent = "granted";
    expect(maySendFunnelEvent(window)).toBe(false);
  });

  it("sync maps unset to a denied hook", () => {
    expect(syncAnalyticsConsentHook()).toBe("unset");
    expect(window.__keAnalyticsConsent).toBe("denied");
  });

  it("ignores unknown stored values", () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, "yes");
    expect(readStoredAnalyticsConsent()).toBe("unset");
  });

  it("settings opener fires the settings event", () => {
    const spy = vi.fn();
    window.addEventListener(ANALYTICS_CONSENT_SETTINGS_EVENT, spy);
    openAnalyticsConsentSettings();
    window.removeEventListener(ANALYTICS_CONSENT_SETTINGS_EVENT, spy);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("DeferredGoogleAnalytics consent gate", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    delete window.__keAnalyticsConsent;
    delete window.gtag;
    delete window.dataLayer;
    document.getElementById("ga4-gtag")?.remove();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("does not load GA or create dataLayer before any choice, even after input and 30s", () => {
    render(<DeferredGoogleAnalytics />);
    window.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(60_000);
    expect(gaScripts()).toHaveLength(0);
    expect(window.dataLayer).toBeUndefined();
  });

  it("does not load GA after Decline, including on a fresh mount (reload)", () => {
    setAnalyticsConsent("denied");
    const first = render(<DeferredGoogleAnalytics />);
    window.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(60_000);
    expect(gaScripts()).toHaveLength(0);
    first.unmount();
    render(<DeferredGoogleAnalytics />);
    window.dispatchEvent(new Event("keydown"));
    vi.advanceTimersByTime(60_000);
    expect(gaScripts()).toHaveLength(0);
  });

  it("loads the GA4 tag after Accept", () => {
    render(<DeferredGoogleAnalytics />);
    act(() => setAnalyticsConsent("granted"));
    const scripts = gaScripts();
    expect(scripts).toHaveLength(1);
    expect(scripts[0]?.getAttribute("src")).toBe(
      "https://www.googletagmanager.com/gtag/js?id=G-W8W90FWPT7",
    );
  });

  it("loads the GA4 tag on mount when Accept was stored earlier", () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, "granted");
    render(<DeferredGoogleAnalytics />);
    window.dispatchEvent(new Event("pointerdown"));
    expect(gaScripts()).toHaveLength(1);
  });

  it("does not load GA if the visitor declines before the deferred load", () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, "granted");
    render(<DeferredGoogleAnalytics />);
    act(() => setAnalyticsConsent("denied"));
    window.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(60_000);
    expect(gaScripts()).toHaveLength(0);
  });
});

describe("FunnelPageView consent gate", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete window.__keAnalyticsConsent;
    delete window.dataLayer;
    window.gtag = vi.fn();
  });
  afterEach(() => {
    cleanup();
    delete window.gtag;
  });

  it("does not queue the page-view event before any choice", () => {
    render(<FunnelPageView event="discovery" surface="home" />);
    expect(window.gtag).not.toHaveBeenCalled();
    expect(window.dataLayer).toBeUndefined();
  });

  it("does not send after Decline", () => {
    setAnalyticsConsent("denied");
    render(<FunnelPageView event="discovery" surface="home" />);
    expect(window.gtag).not.toHaveBeenCalled();
  });

  it("sends once when the visitor accepts while the page is open", () => {
    render(<FunnelPageView event="discovery" surface="home" />);
    act(() => setAnalyticsConsent("granted"));
    act(() => setAnalyticsConsent("granted"));
    expect(window.gtag).toHaveBeenCalledTimes(1);
    expect(vi.mocked(window.gtag!).mock.calls[0]?.[1]).toBe("ke_discovery");
  });

  it("queues on dataLayer after consent even if the tag has not initialised it", () => {
    delete window.gtag;
    setAnalyticsConsent("granted");
    const result = trackFunnelEvent("pricing_view", { surface: "pricing" });
    expect(result.ok && result.sent).toBe(true);
    expect(window.dataLayer).toHaveLength(1);
  });
});
