import type { ReactNode } from "react";
import Link from "next/link";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";
import {
  AGE_REQUIREMENT_NOTICE,
  ENTERTAINMENT_NOTICE,
  HELP_NCPG_URL,
  HELP_PHONE_LABEL,
  HELP_PHONE_TEL,
  SUPPORT_EMAIL,
} from "@/lib/legal/trust-ui";

export const metadata = {
  title: "FAQ",
  description:
    "KosEdge FAQ — what the desk is, 21+ rules, pricing, and responsible gaming.",
};

const FAQS: Array<{ q: string; a: ReactNode }> = [
  {
    q: "What is KosEdge?",
    a: (
      <>
        KosEdge is a sports analytics subscription site. We publish research
        numbers, tools, and notes. {ENTERTAINMENT_NOTICE} Read{" "}
        <Link
          href="/about"
          className="font-semibold text-kos-gold hover:underline"
        >
          About
        </Link>
        .
      </>
    ),
  },
  {
    q: "Is this betting advice?",
    a: (
      <>
        No. {ENTERTAINMENT_NOTICE} See the{" "}
        <Link
          href="/disclaimer"
          className="font-semibold text-kos-gold hover:underline"
        >
          Disclaimer
        </Link>
        .
      </>
    ),
  },
  {
    q: "Do you guarantee results?",
    a: "No. We do not guarantee accuracy, wins, profits, or future outcomes. Models can be wrong. Past results do not predict future results.",
  },
  {
    q: "How old do I need to be?",
    a: (
      <>
        {AGE_REQUIREMENT_NOTICE} If you are under 21, do not use the product
        surfaces.
      </>
    ),
  },
  {
    q: "How much does Pro cost?",
    a: (
      <>
        Current list prices are on the{" "}
        <Link
          href="/pricing"
          className="font-semibold text-kos-gold hover:underline"
        >
          Pricing
        </Link>{" "}
        page. Those figures are display-only until the owner approves them.
      </>
    ),
  },
  {
    q: "Do you partner with sportsbooks?",
    a: "No. We do not name specific sportsbooks as partners. Market prices, when shown, are research comparisons — not an endorsement or affiliate offer.",
  },
  {
    q: "Where can I get help with gambling?",
    a: (
      <>
        Call{" "}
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
        . More on{" "}
        <Link
          href="/responsible-gaming"
          className="font-semibold text-kos-gold hover:underline"
        >
          Responsible Gaming
        </Link>
        .
      </>
    ),
  },
  {
    q: "How do I contact you?",
    a: (
      <>
        Email{" "}
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="font-semibold text-kos-gold hover:underline"
        >
          {SUPPORT_EMAIL}
        </a>{" "}
        or use{" "}
        <Link
          href="/support"
          className="font-semibold text-kos-gold hover:underline"
        >
          Support
        </Link>{" "}
        /{" "}
        <Link
          href="/contact"
          className="font-semibold text-kos-gold hover:underline"
        >
          Contact
        </Link>
        .
      </>
    ),
  },
  {
    q: "How do I cancel?",
    a: (
      <>
        Signed-in subscribers manage or cancel from{" "}
        <Link
          href="/account/billing"
          className="font-semibold text-kos-gold hover:underline"
        >
          Billing
        </Link>
        . If you cannot open billing, email{" "}
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="font-semibold text-kos-gold hover:underline"
        >
          {SUPPORT_EMAIL}
        </a>{" "}
        via{" "}
        <Link
          href="/support"
          className="font-semibold text-kos-gold hover:underline"
        >
          Support
        </Link>
        . Support does not invent a refund window.
      </>
    ),
  },
];

export default function FaqPage() {
  return (
    <main className="min-h-screen bg-kos-black text-kos-text">
      <SiteHeader />
      <article className="mx-auto max-w-3xl px-5 pt-10 pb-16 sm:px-6">
        <h1 className="text-4xl font-extrabold tracking-tight">FAQ</h1>
        <p className="mt-4 text-base leading-7 text-white/80">
          Short answers. Legal pages are drafts until owner and counsel review
          them.
        </p>

        <dl className="mt-10 space-y-8">
          {FAQS.map((item) => (
            <div key={item.q}>
              <dt className="text-xl font-bold text-kos-gold">{item.q}</dt>
              <dd className="mt-2 text-base leading-7 text-white/75">
                {item.a}
              </dd>
            </div>
          ))}
        </dl>
      </article>
      <SiteFooter />
    </main>
  );
}
