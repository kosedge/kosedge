"use client";

import { useEffect } from "react";
import { GA4_MEASUREMENT_ID } from "./ga4";
import {
  hasAnalyticsConsent,
  subscribeAnalyticsConsent,
  syncAnalyticsConsentHook,
} from "./consent";

/**
 * Installs the existing GA4 tag only after the visitor explicitly accepts
 * analytics in the cookie notice. Until then (and after Decline) no gtag.js
 * request is made and no dataLayer is created, so funnel events cannot queue.
 * After consent, the tag loads on first input (or 30s) so public LCP is not
 * blocked by gtag.js.
 */
export default function DeferredGoogleAnalytics() {
  useEffect(() => {
    syncAnalyticsConsentHook();

    let loaded = false;
    let armed = false;
    let late: number | undefined;

    const load = () => {
      if (!hasAnalyticsConsent()) return;
      if (loaded || document.getElementById("ga4-gtag")) return;
      loaded = true;
      const script = document.createElement("script");
      script.id = "ga4-gtag";
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${GA4_MEASUREMENT_ID}`;
      script.onload = () => {
        window.gtag?.("js", new Date());
        window.gtag?.("config", GA4_MEASUREMENT_ID);
      };
      document.head.appendChild(script);
    };

    const onInteract = () => load();

    const arm = () => {
      if (armed || !hasAnalyticsConsent()) return;
      armed = true;
      window.dataLayer = window.dataLayer || [];
      if (typeof window.gtag !== "function") {
        window.gtag = (...args: unknown[]) => {
          window.dataLayer?.push(args);
        };
      }
      window.addEventListener("pointerdown", onInteract, { once: true });
      window.addEventListener("keydown", onInteract, { once: true });
      // Idle would still pull gtag.js into Lighthouse's quiet-window. Real
      // visitors who accepted and never click still get the tag after a delay.
      late = window.setTimeout(load, 30_000);
    };

    arm();
    const unsubscribe = subscribeAnalyticsConsent(() => {
      if (hasAnalyticsConsent()) {
        arm();
        // Accepting is itself a click; load now rather than wait for another.
        load();
      }
    });

    return () => {
      unsubscribe();
      window.removeEventListener("pointerdown", onInteract);
      window.removeEventListener("keydown", onInteract);
      if (late !== undefined) window.clearTimeout(late);
    };
  }, []);

  return null;
}
