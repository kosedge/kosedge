"use client";

import { useEffect } from "react";
import {
  trackFunnelEvent,
  type FunnelEventParams,
  type FunnelSurface,
} from "./events";
import { hasAnalyticsConsent, subscribeAnalyticsConsent } from "./consent";

type PageViewEvent =
  | "discovery"
  | "free_value_view"
  | "pricing_view"
  | "signup_start";

/**
 * Fires a catalog page-view event once per mount via the existing GA4 tag,
 * and only once analytics consent is granted. If the visitor accepts while
 * the page is open, the event fires then. Nothing is queued before consent.
 * Safe on public server pages: renders nothing.
 */
export function FunnelPageView({
  event,
  surface,
}: {
  event: PageViewEvent;
  surface: FunnelSurface;
}) {
  useEffect(() => {
    let fired = false;
    const fire = () => {
      if (fired || !hasAnalyticsConsent()) return;
      fired = true;
      const params = { surface } as FunnelEventParams[PageViewEvent];
      trackFunnelEvent(event, params);
    };
    fire();
    const unsubscribe = subscribeAnalyticsConsent(fire);
    return unsubscribe;
  }, [event, surface]);

  return null;
}
