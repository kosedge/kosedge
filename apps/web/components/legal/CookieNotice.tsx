"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  AGE_GATE_STORAGE_KEY,
  isAgeGateExemptPath,
} from "@/lib/legal/trust-ui";
import { useIsClient, useLocalYesFlag } from "@/lib/legal/use-local-flag";
import {
  ANALYTICS_CONSENT_SETTINGS_EVENT,
  readStoredAnalyticsConsent,
  setAnalyticsConsent,
  subscribeAnalyticsConsent,
  type FunnelConsentDecision,
} from "@/lib/analytics/consent";

function useStoredConsent(): FunnelConsentDecision {
  return useSyncExternalStore(
    subscribeAnalyticsConsent,
    readStoredAnalyticsConsent,
    () => "unset" as FunnelConsentDecision,
  );
}

const CHOICE_BUTTON_CLASS =
  "inline-flex min-h-11 min-w-28 shrink-0 items-center justify-center rounded-xl border border-kos-gold bg-kos-gold px-4 py-2 text-sm font-semibold text-black hover:opacity-90";

export default function CookieNotice({ pathname }: { pathname?: string }) {
  const routedPath = usePathname() || "/";
  const path = pathname ?? routedPath;
  const isClient = useIsClient();
  const choice = useStoredConsent();
  const [ageConfirmed] = useLocalYesFlag(AGE_GATE_STORAGE_KEY);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const open = () => setSettingsOpen(true);
    window.addEventListener(ANALYTICS_CONSENT_SETTINGS_EVENT, open);
    return () =>
      window.removeEventListener(ANALYTICS_CONSENT_SETTINGS_EVENT, open);
  }, []);

  const ageGateBlocking = !isAgeGateExemptPath(path) && !ageConfirmed;
  const needsChoice = choice === "unset" || settingsOpen;
  if (!isClient || !needsChoice || ageGateBlocking) return null;

  const choose = (value: "granted" | "denied") => {
    setAnalyticsConsent(value);
    setSettingsOpen(false);
  };

  return (
    <aside
      role="region"
      aria-label="Cookie notice"
      data-testid="cookie-notice"
      className="fixed inset-x-0 bottom-0 z-[70] border-t border-white/12 bg-black/90 px-5 py-4 backdrop-blur"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-6 text-white/75">
          We use cookies needed to run the site (session and preferences).
          Google Analytics and analytics events load only if you choose Accept.
          If you choose Decline, Google Analytics and analytics events stay off.
          The odds calculator saves your last inputs in this browser, and
          Sentry, when enabled, collects error reports, regardless of this
          choice. Sentry, when enabled, records masked session replays only if
          you choose Accept. You can change your choice later with Cookie
          settings. Details are in our{" "}
          <Link
            href="/privacy"
            className="font-semibold text-kos-gold hover:underline"
          >
            Privacy Policy
          </Link>
          .
          {settingsOpen && choice !== "unset" ? (
            <span
              className="mt-1 block text-white/60"
              data-testid="cookie-notice-current"
            >
              Current choice: {choice === "granted" ? "Accepted" : "Declined"}.
            </span>
          ) : null}
        </p>
        <div className="flex shrink-0 gap-3">
          <button
            type="button"
            className={CHOICE_BUTTON_CLASS}
            onClick={() => choose("denied")}
          >
            Decline
          </button>
          <button
            type="button"
            className={CHOICE_BUTTON_CLASS}
            onClick={() => choose("granted")}
          >
            Accept
          </button>
        </div>
      </div>
    </aside>
  );
}
