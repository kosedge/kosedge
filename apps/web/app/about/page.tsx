import Link from "next/link";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";
import {
  AGE_REQUIREMENT_NOTICE,
  ENTERTAINMENT_NOTICE,
} from "@/lib/legal/trust-ui";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata({
  title: "About",
  description:
    "KosEdge is a multi-sport analytics desk. Built on Data. Driven by Edge. For entertainment and informational purposes, not betting advice.",
  path: "/about",
});

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-kos-black text-kos-text">
      <SiteHeader />
      <article className="mx-auto max-w-3xl px-5 pt-10 pb-20 sm:px-6">
        <h1 className="text-4xl font-extrabold tracking-tight">
          About <span className="text-kos-gold">KosEdge</span>
        </h1>
        <p className="mt-4 text-base leading-7 text-white/80">
          KosEdge is a multi-sport analytics and handicapping desk.
        </p>
        <p className="mt-3 text-base leading-7 text-white/75">
          We build independent numbers, reprice them with real information, and
          measure them against the market. No locks. No hype. Process over
          vibes.
        </p>
        <p className="mt-4 text-base leading-7 text-white/75">
          {AGE_REQUIREMENT_NOTICE} {ENTERTAINMENT_NOTICE}
        </p>
        <p className="mt-4 text-base font-medium text-kos-gold">
          Built on Data. Driven by Edge.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/edge-board"
            className="inline-flex rounded-xl bg-kos-gold px-5 py-3 text-sm font-semibold text-black hover:opacity-90"
          >
            Edge Board
          </Link>
          <Link
            href="/pricing"
            className="inline-flex rounded-xl border border-kos-border bg-kos-surface/40 px-5 py-3 text-sm font-semibold text-kos-text hover:border-kos-gold/40"
          >
            Pricing
          </Link>
          <Link
            href="/faq"
            className="inline-flex rounded-xl border border-kos-border bg-kos-surface/40 px-5 py-3 text-sm font-semibold text-kos-text hover:border-kos-gold/40"
          >
            FAQ
          </Link>
        </div>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">Why this exists</h2>
        <p className="mt-3 text-base leading-7 text-white/75">
          Sportsbooks run models. Serious researchers run models. Many people
          are left with narratives, parlays, and &quot;feels.&quot;
        </p>
        <p className="mt-3 text-base leading-7 text-white/75">
          KosEdge exists to make a structured projection process usable — not to
          sell picks or guaranteed outcomes.
        </p>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">What we are</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
          <li>A modeling and simulation engine</li>
          <li>A structured handicapping desk</li>
          <li>A live Edge Board for comparing our numbers to the market</li>
          <li>
            A platform built around process, thresholds, and documentation
          </li>
        </ul>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">How the desk works</h2>
        <ol className="mt-4 list-decimal space-y-3 pl-5 text-base leading-7 text-white/75">
          <li>
            <span className="font-semibold text-kos-text">Model</span> —
            independent research fair (simulation / efficiency backbone)
          </li>
          <li>
            <span className="font-semibold text-kos-text">KEI</span> — final
            handicap after information and situation (injuries, rest, weather,
            confirmation)
          </li>
          <li>
            <span className="font-semibold text-kos-text">Edge</span> — KEI
            versus the best available market price
          </li>
        </ol>
        <p className="mt-4 text-base leading-7 text-white/75">
          We price first, then decide. Passing is part of the system.
        </p>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">What you get</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
          <li>Multi-sport Edge Boards (public boards may show Coming Soon)</li>
          <li>Season engines and game projections where live</li>
          <li>Survivor tools</li>
          <li>Fantasy draft desk and rankings</li>
          <li>Insights doctrine and weekly desk notes</li>
          <li>Transparent process language, not black-box &quot;locks&quot;</li>
        </ul>
        <p className="mt-4 text-base leading-7 text-white/75">
          Some surfaces are free. Deeper desk work and ongoing notes sit behind
          Pro. See{" "}
          <Link
            href="/pricing"
            className="font-semibold text-kos-gold hover:underline"
          >
            Pricing
          </Link>
          .
        </p>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">Who it&apos;s for</h2>
        <p className="mt-3 text-base leading-7 text-white/75">
          People who want a structured number and a documented process — not
          constant action.
        </p>
        <p className="mt-3 text-base leading-7 text-white/75">
          We do not claim you will win, beat the market, or earn a return.
          {ENTERTAINMENT_NOTICE}
        </p>

        <hr className="my-10 border-white/15" />

        <h2 className="text-2xl font-bold text-kos-gold">Start here</h2>
        <ul className="mt-4 space-y-3 text-base leading-7 text-white/75">
          <li>
            <Link
              href="/faq"
              className="font-semibold text-kos-gold hover:underline"
            >
              FAQ
            </Link>
          </li>
          <li>
            <Link
              href="/methodology"
              className="font-semibold text-kos-gold hover:underline"
            >
              Methodology
            </Link>
          </li>
          <li>
            <Link
              href="/disclaimer"
              className="font-semibold text-kos-gold hover:underline"
            >
              Disclaimer
            </Link>{" "}
            and{" "}
            <Link
              href="/responsible-gaming"
              className="font-semibold text-kos-gold hover:underline"
            >
              Responsible Gaming
            </Link>
          </li>
          <li>
            <Link
              href="/contact"
              className="font-semibold text-kos-gold hover:underline"
            >
              Contact
            </Link>
          </li>
        </ul>

        <p className="mt-12 text-base font-medium text-kos-gold">
          Built on Data. Driven by Edge.
        </p>
      </article>
      <SiteFooter />
    </main>
  );
}
