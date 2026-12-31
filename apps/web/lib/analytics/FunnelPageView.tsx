"use client";

import { useEffect } from "react";
import {
  trackFunnelEvent,
  type FunnelEventParams,
  type FunnelSurface,
} from "./events";

type PageViewEvent =
  | "discovery"
  | "free_value_view"
  | "pricing_view"
  | "signup_start";

/**
 * Fires a catalog page-view event once on mount via the existing GA4 tag.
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
    const params = { surface } as FunnelEventParams[PageViewEvent];
    trackFunnelEvent(event, params);
  }, [event, surface]);

  return null;
}
