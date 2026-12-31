"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AGE_GATE_STORAGE_KEY,
  AGE_REQUIREMENT_NOTICE,
  ENTERTAINMENT_NOTICE,
  HELP_NCPG_URL,
  HELP_PHONE_LABEL,
  HELP_PHONE_TEL,
  isAgeGateExemptPath,
} from "@/lib/legal/trust-ui";
import { useIsClient, useLocalYesFlag } from "@/lib/legal/use-local-flag";

export default function AgeGate({ pathname }: { pathname?: string }) {
  const routedPath = usePathname() || "/";
  const path = pathname ?? routedPath;
  const exempt = isAgeGateExemptPath(path);
  const isClient = useIsClient();
  const [confirmed, confirm] = useLocalYesFlag(AGE_GATE_STORAGE_KEY);
  const [declined, setDeclined] = useState(false);

  if (!isClient || exempt || confirmed) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="age-gate-title"
      data-testid="age-gate"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-kos-black px-6 py-7 text-kos-text shadow-xl">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-kos-gold">
          21+
        </p>
        <h2 id="age-gate-title" className="mt-2 text-2xl font-extrabold">
          Confirm your age
        </h2>
        <p className="mt-3 text-sm leading-6 text-white/75">
          {AGE_REQUIREMENT_NOTICE} {ENTERTAINMENT_NOTICE}
        </p>

        {declined ? (
          <div className="mt-5 rounded-xl border border-white/12 bg-white/5 px-4 py-3 text-sm leading-6 text-white/80">
            <p>You must be 21 or older to enter this site.</p>
            <p className="mt-2">
              If you or someone you know needs help:{" "}
              <a
                href={HELP_PHONE_TEL}
                className="font-semibold text-kos-gold hover:underline"
              >
                {HELP_PHONE_LABEL}
              </a>{" "}
              ·{" "}
              <a
                href={HELP_NCPG_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-kos-gold hover:underline"
              >
                ncpgambling.org
              </a>
            </p>
            <p className="mt-2">
              <Link
                href="/responsible-gaming"
                className="font-semibold text-kos-gold hover:underline"
              >
                Responsible Gaming
              </Link>
            </p>
          </div>
        ) : null}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-kos-gold px-4 py-3 text-sm font-semibold text-black hover:opacity-90"
            onClick={confirm}
          >
            I am 21 or older
          </button>
          <button
            type="button"
            className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-semibold text-white/80 hover:bg-white/10"
            onClick={() => setDeclined(true)}
          >
            I am under 21
          </button>
        </div>
      </div>
    </div>
  );
}
