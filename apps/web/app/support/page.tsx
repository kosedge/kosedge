import Link from "next/link";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";
import {
  HELP_NCPG_URL,
  HELP_PHONE_LABEL,
  HELP_PHONE_TEL,
  SUPPORT_EMAIL,
} from "@/lib/legal/trust-ui";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "Support",
  description:
    "Email Kos Edge Support at support@kosedge.com. Response times vary; we're a focused desk, not a call center.",
  path: "/support",
});

export default function SupportPage() {
  return (
    <main className="min-h-screen bg-kos-black text-kos-text">
      <SiteHeader />
      <article className="mx-auto max-w-3xl px-5 pt-10 pb-16 sm:px-6">
        <h1 className="text-4xl font-extrabold tracking-tight">Support</h1>
        <p className="mt-4 text-base leading-7 text-white/80">
          We read everything. Response times vary; we&apos;re a focused desk,
          not a call center.
        </p>
        <p className="mt-3 text-base leading-7 text-white/75">
          Email{" "}
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="font-semibold text-kos-gold hover:underline"
          >
            {SUPPORT_EMAIL}
          </a>{" "}
          is the default paid-product intake. No phone queue. No live chat at
          launch.
        </p>

        <h2 className="mt-8 text-2xl font-bold text-kos-gold">
          What support exists to do
        </h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
          <li>Restore access to an account the customer already paid for.</li>
          <li>
            Answer billing questions (receipt, renewal, cancel, refund-request
            routing).
          </li>
          <li>
            Record data / display issues honestly, without promising a number
            will change.
          </li>
          <li>
            Refer responsible-gaming requests to independent help lines. Kos
            Edge does not counsel.
          </li>
        </ul>
        <p className="mt-4 text-base leading-7 text-white/75">
          Support does not exist to handicap, to override Coming Soon, to
          &quot;make a PLAY,&quot; or to argue a model vs a market. NFL and CFB
          public boards stay Coming Soon. Support will not enable those surfaces
          from a message.
        </p>

        <h2 className="mt-8 text-2xl font-bold text-kos-gold">How to write</h2>
        <p className="mt-3 text-base leading-7 text-white/75">
          Start the subject with one of:
        </p>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
          <li>[BILLING]</li>
          <li>[ACCESS]</li>
          <li>[DATA]</li>
          <li>[RG]</li>
          <li>[PRIVACY]</li>
          <li>[BUSINESS]</li>
        </ul>
        <p className="mt-4 text-base leading-7 text-white/75">
          If this is about billing or access, include the email on the account.
          If it is a data issue, include the sport / page URL. Do not send full
          card numbers, CVV, bank passwords, or session cookies.
        </p>

        <h2 className="mt-8 text-2xl font-bold text-kos-gold">
          Business / partnerships
        </h2>
        <p className="mt-3 text-base leading-7 text-white/75">
          Same inbox is fine for now — include &quot;Business&quot; in the
          subject line. We do not name sportsbooks as partners on this site.
        </p>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">Before you write</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
          <li>Account / billing issues → include the email on the account</li>
          <li>Data / privacy requests → say so clearly in the subject</li>
          <li>Product feedback → welcomed; specific beats vague</li>
          <li>
            Common questions → see the{" "}
            <Link
              href="/faq"
              className="font-semibold text-kos-gold hover:underline"
            >
              FAQ
            </Link>
            {" or "}
            <Link
              href="/contact"
              className="font-semibold text-kos-gold hover:underline"
            >
              Contact
            </Link>
          </li>
        </ul>
        <p className="mt-4 text-base leading-7 text-white/75">
          Billing, cancel, and refund copy follow{" "}
          <Link
            href="/terms"
            className="font-semibold text-kos-gold hover:underline"
          >
            Terms
          </Link>{" "}
          and{" "}
          <Link
            href="/privacy"
            className="font-semibold text-kos-gold hover:underline"
          >
            Privacy
          </Link>
          . Support does not invent a refund window.
        </p>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">
          Responsible gambling
        </h2>
        <p className="mt-3 text-base leading-7 text-white/75">
          If you need help with gambling behavior, skip the wait:{" "}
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
          </a>{" "}
          ·{" "}
          <Link
            href="/responsible-gaming"
            className="font-semibold text-kos-gold hover:underline"
          >
            Responsible Gaming
          </Link>
        </p>

        <p className="mt-12 text-base font-medium text-kos-gold">
          Built on Data. Driven by Edge.
        </p>
      </article>
      <SiteFooter />
    </main>
  );
}
