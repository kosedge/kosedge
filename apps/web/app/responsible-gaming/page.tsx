import Link from "next/link";
import LegalPageShell from "@/components/legal/LegalPageShell";
import {
  AGE_REQUIREMENT_NOTICE,
  ENTERTAINMENT_NOTICE,
  HELP_NCPG_URL,
  HELP_PHONE_LABEL,
  HELP_PHONE_TEL,
} from "@/lib/legal/trust-ui";

export const metadata = {
  title: "Responsible Gaming",
  description:
    "KosEdge is 21+. For entertainment and informational purposes, not betting advice. No guarantees. Help: 1-800-GAMBLER.",
};

/** DRAFT – REQUIRES OWNER/COUNSEL REVIEW BEFORE LAUNCH */

export default function ResponsibleGamingPage() {
  return (
    <LegalPageShell title="Responsible Gaming" updated="December 31, 2026">
      <p className="mt-4 text-base leading-7 text-white/80">
        {AGE_REQUIREMENT_NOTICE} {ENTERTAINMENT_NOTICE}
      </p>
      <p className="mt-3 text-base leading-7 text-white/75">
        KosEdge is an analytics and research site. It is not a sportsbook. We do
        not take bets, hold deposits, or name sportsbooks as partners.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">Get help</h2>
      <p className="mt-3 text-base leading-7 text-white/75">
        If betting is no longer fun, or you need help, resources are available:
      </p>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
        <li>
          <a
            href={HELP_PHONE_TEL}
            className="font-semibold text-kos-gold hover:underline"
          >
            {HELP_PHONE_LABEL}
          </a>
        </li>
        <li>
          <a
            href={HELP_NCPG_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-kos-gold hover:underline"
          >
            ncpgambling.org
          </a>
        </li>
        <li>Local responsible-gambling resources in your area</li>
      </ul>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">21+ notice</h2>
      <p className="mt-3 text-base leading-7 text-white/75">
        {AGE_REQUIREMENT_NOTICE} In many U.S. jurisdictions you must be 21 or
        older to gamble. If you are under 21, leave the site. If betting is
        illegal where you live, do not use this information to wager.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">
        What this site is — and is not
      </h2>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
        <li>{ENTERTAINMENT_NOTICE}</li>
        <li>
          Numbers, models, and tools are estimates, not instructions to bet
        </li>
        <li>We do not guarantee accuracy, results, or future outcomes</li>
        <li>Past results do not predict future results</li>
        <li>You are solely responsible for your own decisions</li>
      </ul>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">
        If gambling is causing harm
      </h2>
      <p className="mt-3 text-base leading-7 text-white/75">
        Warning signs can include chasing losses, betting money you cannot
        afford to lose, hiding activity, or feeling you cannot stop. If that
        sounds familiar, call{" "}
        <a
          href={HELP_PHONE_TEL}
          className="font-semibold text-kos-gold hover:underline"
        >
          {HELP_PHONE_LABEL}
        </a>{" "}
        or visit{" "}
        <a
          href={HELP_NCPG_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-kos-gold hover:underline"
        >
          ncpgambling.org
        </a>
        .
      </p>
      <p className="mt-3 text-base leading-7 text-white/75">
        See also our{" "}
        <Link
          href="/disclaimer"
          className="font-semibold text-kos-gold hover:underline"
        >
          Disclaimer
        </Link>{" "}
        and{" "}
        <Link
          href="/terms"
          className="font-semibold text-kos-gold hover:underline"
        >
          Terms
        </Link>
        .
      </p>
    </LegalPageShell>
  );
}
