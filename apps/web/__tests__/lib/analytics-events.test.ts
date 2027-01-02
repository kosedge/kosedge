import { afterEach, describe, expect, it, vi } from "vitest";
import { GA4_MEASUREMENT_ID } from "@/lib/analytics/ga4";
import {
  ALLOWED_FUNNEL_PARAM_KEYS,
  FUNNEL_EVENT_KEYS,
  FUNNEL_EVENTS,
  buildFunnelEvent,
  trackFunnelEvent,
} from "@/lib/analytics/events";
import { PII_PARAM_KEYS, isPiiParamKey } from "@/lib/analytics/pii";
import { maySendFunnelEvent, readFunnelConsent } from "@/lib/analytics/consent";

describe("funnel measurement catalog", () => {
  it("covers the #13 funnel stages with stable ke_* names", () => {
    expect(FUNNEL_EVENT_KEYS.sort()).toEqual(
      [
        "cancel",
        "checkout_complete",
        "checkout_start",
        "discovery",
        "free_value_view",
        "pricing_view",
        "renewal",
        "signup_complete",
        "signup_start",
      ].sort(),
    );

    for (const key of FUNNEL_EVENT_KEYS) {
      const name = FUNNEL_EVENTS[key];
      expect(name.startsWith("ke_")).toBe(true);
      expect(name.length).toBeLessThanOrEqual(40);
      expect(name).toMatch(/^ke_[a-z0-9_]+$/);
    }
  });

  it("keeps a single GA4 measurement ID and no PII param keys", () => {
    expect(GA4_MEASUREMENT_ID).toBe("G-W8W90FWPT7");
    const allowed = new Set<string>(ALLOWED_FUNNEL_PARAM_KEYS);
    for (const key of PII_PARAM_KEYS) {
      expect(allowed.has(key)).toBe(false);
      expect(isPiiParamKey(key)).toBe(true);
    }
  });

  it("builds discovery and free-value events with pathname-only page_path", () => {
    const discovery = buildFunnelEvent("discovery", {
      surface: "home",
      page_path: "/?email=ada@example.com#hero",
    });
    expect(discovery.ok).toBe(true);
    if (!discovery.ok) return;
    expect(discovery.event.name).toBe("ke_discovery");
    expect(discovery.event.params.surface).toBe("home");
    expect(discovery.event.params.page_path).toBe("/");
    expect(JSON.stringify(discovery.event.params)).not.toMatch(/@/);

    const free = buildFunnelEvent("free_value_view", {
      surface: "insights",
      page_path: "/insights",
    });
    expect(free.ok).toBe(true);
    if (!free.ok) return;
    expect(free.event.name).toBe("ke_free_value_view");
  });

  it("builds signup, checkout, cancel, and renewal without identity fields", () => {
    const signupStart = buildFunnelEvent("signup_start", {
      surface: "signup",
      page_path: "/auth/signup",
      method: "credentials",
    });
    const signupDone = buildFunnelEvent("signup_complete", {
      surface: "signup",
      page_path: "/auth/signup",
      method: "credentials",
    });
    const checkoutStart = buildFunnelEvent("checkout_start", {
      surface: "checkout",
      plan_code: "pro",
      plan_interval: "month",
    });
    const checkoutDone = buildFunnelEvent("checkout_complete", {
      surface: "checkout",
      plan_code: "pro",
      plan_interval: "year",
      value: 199,
      currency: "USD",
    });
    const cancel = buildFunnelEvent("cancel", {
      surface: "billing",
      plan_code: "pro",
    });
    const renewal = buildFunnelEvent("renewal", {
      surface: "billing",
      plan_code: "pro",
      plan_interval: "year",
      value: 199,
      currency: "USD",
    });
    const pricing = buildFunnelEvent("pricing_view", {
      surface: "pricing",
      page_path: "/pricing",
      plan_code: "pro",
    });

    for (const result of [
      signupStart,
      signupDone,
      checkoutStart,
      checkoutDone,
      cancel,
      renewal,
      pricing,
    ]) {
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      const serialized = JSON.stringify(result.event);
      expect(serialized).not.toMatch(/email|user_id|customer_id|@/i);
      expect(result.event.params).not.toHaveProperty("email");
      expect(result.event.params).not.toHaveProperty("user_id");
    }

    expect(checkoutDone.ok && checkoutDone.event.name).toBe(
      "ke_checkout_complete",
    );
    expect(renewal.ok && renewal.event.name).toBe("ke_renewal");
  });

  it("rejects PII keys and email-shaped values", () => {
    const withEmailKey = buildFunnelEvent("signup_complete", {
      surface: "signup",
      email: "ada@example.com",
    } as unknown as { surface: "signup" });
    expect(withEmailKey).toEqual({ ok: false, reason: "pii_key:email" });

    const withEmailValue = buildFunnelEvent("discovery", {
      surface: "home",
      page_path: "ada@example.com",
    });
    expect(withEmailValue.ok).toBe(false);
    if (withEmailValue.ok) return;
    expect(withEmailValue.reason).toBe("pii_value:page_path");
  });

  it("rejects unknown params and invalid enumerations", () => {
    expect(
      buildFunnelEvent("discovery", {
        surface: "not-a-surface",
      } as unknown as { surface: "home" }),
    ).toEqual({ ok: false, reason: "invalid_surface" });

    expect(
      buildFunnelEvent("checkout_complete", {
        surface: "checkout",
        extra: "nope",
      } as unknown as { surface: "checkout" }),
    ).toEqual({ ok: false, reason: "unknown_param:extra" });
  });
});

describe("trackFunnelEvent helper", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete window.gtag;
    delete window.dataLayer;
    delete window.__keAnalyticsConsent;
  });

  it("sends a validated event through the existing gtag hook", () => {
    const gtag = vi.fn();
    window.gtag = gtag;
    window.__keAnalyticsConsent = "granted";

    const result = trackFunnelEvent("discovery", {
      surface: "home",
      page_path: "/",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.sent).toBe(true);
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag).toHaveBeenCalledWith("event", "ke_discovery", {
      surface: "home",
      page_path: "/",
    });
  });

  it("falls back to dataLayer when gtag is not installed yet", () => {
    window.__keAnalyticsConsent = "granted";
    window.dataLayer = [];
    const result = trackFunnelEvent("free_value_view", {
      surface: "methodology",
      page_path: "/methodology",
    });
    expect(result.ok && result.sent).toBe(true);
    expect(window.dataLayer).toEqual([
      [
        "event",
        "ke_free_value_view",
        { surface: "methodology", page_path: "/methodology" },
      ],
    ]);
  });

  it("does not send when consent is denied", () => {
    const gtag = vi.fn();
    window.gtag = gtag;
    window.__keAnalyticsConsent = "denied";

    const result = trackFunnelEvent("pricing_view", {
      surface: "pricing",
      page_path: "/pricing",
    });

    expect(result.ok && result.sent).toBe(false);
    expect(gtag).not.toHaveBeenCalled();
    expect(readFunnelConsent(window)).toBe("denied");
    expect(maySendFunnelEvent(window)).toBe(false);
  });

  it("does not send when no consent choice has been made", () => {
    const gtag = vi.fn();
    window.gtag = gtag;
    window.dataLayer = [];

    const result = trackFunnelEvent("discovery", {
      surface: "home",
      page_path: "/",
    });

    expect(result.ok && result.sent).toBe(false);
    expect(gtag).not.toHaveBeenCalled();
    expect(window.dataLayer).toEqual([]);
    expect(readFunnelConsent(window)).toBe("unset");
    expect(maySendFunnelEvent(window)).toBe(false);
  });

  it("does not send invalid payloads", () => {
    const gtag = vi.fn();
    window.gtag = gtag;
    window.__keAnalyticsConsent = "granted";
    const result = trackFunnelEvent("signup_complete", {
      surface: "signup",
      user_id: "cus_123",
    } as unknown as { surface: "signup" });
    expect(result.ok).toBe(false);
    expect(gtag).not.toHaveBeenCalled();
  });
});
