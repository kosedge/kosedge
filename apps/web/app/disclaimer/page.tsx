import Link from "next/link";
import LegalPageShell from "@/components/legal/LegalPageShell";
import {
  AGE_REQUIREMENT_NOTICE,
  ENTERTAINMENT_NOTICE,
  HELP_NCPG_URL,
  HELP_PHONE_LABEL,
  HELP_PHONE_TEL,
} from "@/lib/legal/trust-ui";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Disclaimer",
  description:
    "KosEdge Analytics disclaimer: entertainment and informational only. Not advice. Models and KEI are estimates, not instructions to bet.",
  path: "/disclaimer",
});

/** DRAFT – REQUIRES OWNER/COUNSEL REVIEW BEFORE LAUNCH */

export default function DisclaimerPage() {
  return (
    <LegalPageShell title="Disclaimer" updated="December 31, 2026">
      <p className="mt-4 text-base leading-7 text-white/80">
        KosEdge Analytics provides sports analytics, projections, and
        educational content. {ENTERTAINMENT_NOTICE}
      </p>
      <p className="mt-3 text-base leading-7 text-white/75">
        Nothing on this site is financial, legal, tax, or betting advice.
      </p>
      <p className="mt-3 text-base leading-7 text-white/75">
        KosEdge is not a sportsbook, broker, or advisor. We do not place bets
        for you and we do not tell you that you must wager. We do not name
        sportsbooks as partners.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">Your responsibility</h2>
      <p className="mt-3 text-base leading-7 text-white/75">
        You are solely responsible for:
      </p>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
        <li>your own decisions</li>
        <li>understanding the risks of sports betting</li>
        <li>complying with the laws where you live</li>
      </ul>
      <p className="mt-4 text-base leading-7 text-white/75">
        {AGE_REQUIREMENT_NOTICE} If betting is illegal where you are, do not use
        this information to wager.
      </p>
      <p className="mt-3 text-base leading-7 text-white/75">
        Only risk money you can afford to lose.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">
        What our numbers are — and are not
      </h2>
      <p className="mt-3 text-base leading-7 text-white/75">
        Model outputs, KEI lines, edges, tags, simulations, rankings, and tools
        are research estimates, not guarantees and not instructions to bet.
      </p>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
        <li>Markets move</li>
        <li>Information is incomplete</li>
        <li>Models can be wrong</li>
        <li>Past results do not guarantee future outcomes</li>
      </ul>
      <p className="mt-4 text-base leading-7 text-white/75">
        Use the desk as a decision-support framework. Final choices — including
        the choice to pass — are yours.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">No warranties</h2>
      <p className="mt-3 text-base leading-7 text-white/75">
        We do not guarantee accuracy, completeness, availability, or results.
      </p>
      <p className="mt-3 text-base leading-7 text-white/75">
        Content may contain errors, delays, or gaps from third-party data, model
        limits, or rapid information changes.
      </p>
      <p className="mt-3 text-base leading-7 text-white/75">
        Use this platform at your own risk. To the fullest extent permitted by
        law, KosEdge is not liable for losses or decisions made using this site.
      </p>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">Responsible gambling</h2>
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
        <li>
          <Link
            href="/responsible-gaming"
            className="font-semibold text-kos-gold hover:underline"
          >
            Responsible Gaming
          </Link>
        </li>
      </ul>

      <hr className="my-10 border-white/15" />

      <h2 className="text-2xl font-bold text-kos-gold">Questions</h2>
      <p className="mt-3 text-base leading-7 text-white/75">
        For product questions, use the{" "}
        <Link
          href="/contact"
          className="font-semibold text-kos-gold hover:underline"
        >
          Contact
        </Link>{" "}
        page.
      </p>
      <p className="mt-3 text-base leading-7 text-white/75">
        This page is a disclaimer, not legal advice to you.
      </p>

      <p className="mt-12 text-base font-medium text-kos-gold">
        Built on Data. Driven by Edge.
      </p>
    </LegalPageShell>
  );
}
