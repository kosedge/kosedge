"use client";

import { openAnalyticsConsentSettings } from "@/lib/analytics/consent";

/** Reopens the cookie notice so the visitor can change Accept / Decline. */
export default function CookieSettingsButton({
  className = "hover:text-kos-gold transition",
}: {
  className?: string;
}) {
  return (
    <button
      type="button"
      data-testid="cookie-settings"
      className={className}
      onClick={() => openAnalyticsConsentSettings()}
    >
      Cookie settings
    </button>
  );
}
