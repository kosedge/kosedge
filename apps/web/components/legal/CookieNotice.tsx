"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AGE_GATE_STORAGE_KEY,
  COOKIE_NOTICE_STORAGE_KEY,
  isAgeGateExemptPath,
} from "@/lib/legal/trust-ui";
import { useIsClient, useLocalYesFlag } from "@/lib/legal/use-local-flag";

export default function CookieNotice({ pathname }: { pathname?: string }) {
  const routedPath = usePathname() || "/";
  const path = pathname ?? routedPath;
  const isClient = useIsClient();
  const [acknowledged, accept] = useLocalYesFlag(COOKIE_NOTICE_STORAGE_KEY);
  const [ageConfirmed] = useLocalYesFlag(AGE_GATE_STORAGE_KEY);

  const ageGateBlocking = !isAgeGateExemptPath(path) && !ageConfirmed;
  if (!isClient || acknowledged || ageGateBlocking) return null;

  return (
    <aside
      role="region"
      aria-label="Cookie notice"
      data-testid="cookie-notice"
      className="fixed inset-x-0 bottom-0 z-[70] border-t border-white/12 bg-black/90 px-5 py-4 backdrop-blur"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-6 text-white/75">
          We use cookies needed to run the site (session and preferences) and
          analytics cookies to understand usage. Details are in our{" "}
          <Link
            href="/privacy"
            className="font-semibold text-kos-gold hover:underline"
          >
            Privacy Policy
          </Link>
          .
        </p>
        <button
          type="button"
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-kos-gold px-4 py-2 text-sm font-semibold text-black hover:opacity-90"
          onClick={accept}
        >
          OK
        </button>
      </div>
    </aside>
  );
}
