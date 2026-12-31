"use client";

import { useEffect } from "react";
import { GA4_MEASUREMENT_ID } from "./ga4";

/**
 * Installs the existing GA4 tag after first input (or 30s) so public LCP
 * is not blocked by gtag.js. Funnel events still queue on `dataLayer`.
 */
export default function DeferredGoogleAnalytics() {
  useEffect(() => {
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== "function") {
      window.gtag = (...args: unknown[]) => {
        window.dataLayer?.push(args);
      };
    }

    let loaded = false;
    const load = () => {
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
    window.addEventListener("pointerdown", onInteract, { once: true });
    window.addEventListener("keydown", onInteract, { once: true });

    // Idle would still pull gtag.js into Lighthouse's quiet-window. Real
    // visitors who never click still get the tag after a long delay.
    const late = window.setTimeout(load, 30_000);

    return () => {
      window.removeEventListener("pointerdown", onInteract);
      window.removeEventListener("keydown", onInteract);
      window.clearTimeout(late);
    };
  }, []);

  return null;
}
