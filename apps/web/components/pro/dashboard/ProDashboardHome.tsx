import Link from "next/link";
import type { DashboardInsight } from "@/lib/pro/dashboard-insights";
import type { SportBoardStatus } from "@/lib/pro/board-status";
import type { UserPreferenceRecord } from "@/lib/preferences";
import {
  FOOTBALL_PUBLIC_NUMBERS_HEADING,
  isFootballPublicFlagOff,
} from "@/lib/cfb-edge-board-public";
import { PRO_BILLING_HREF } from "@/lib/pro/billing-href";
import { SPORTS, sportDisplayLabel } from "@/lib/sports";

export default function ProDashboardHome({
  preferences,
  insights,
  boards,
}: {
  preferences: UserPreferenceRecord | null;
  insights: DashboardInsight[];
  boards: SportBoardStatus[];
}) {
  const selected = preferences?.sports ?? [];
  const onboarded = Boolean(preferences?.onboardingCompletedAt);
  const sportCards = selected.length
    ? boards.filter((b) => selected.includes(b.sport))
    : boards;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-kos-gold">
        Pro home
      </p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
        Your desk
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-white/70">
        Sports you follow, latest Insights, and honest board status. Empty stays
        empty — this page does not invent lines, tickets, or records.
      </p>

      {!onboarded ? (
        <section
          className="mt-6 rounded-2xl border border-kos-gold/35 bg-kos-gold/10 p-5"
          data-testid="pro-first-run"
        >
          <h2 className="text-lg font-semibold text-kos-gold">Finish setup</h2>
          <p className="mt-1 text-sm text-white/70">
            Pick sports, odds format, and timezone so this home matches how you
            read a slate.
          </p>
          <Link
            href="/pro/onboarding"
            className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-kos-gold px-4 text-sm font-semibold text-black hover:opacity-90"
          >
            Start onboarding
          </Link>
        </section>
      ) : null}

      <section className="mt-10" aria-labelledby="pro-sports-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="pro-sports-heading" className="text-lg font-semibold">
            Your sports
          </h2>
          <Link
            href="/pro/onboarding"
            className="text-sm text-kos-gold hover:underline"
          >
            Edit preferences
          </Link>
        </div>
        {selected.length === 0 ? (
          <p
            className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-white/65"
            data-testid="pro-sports-empty"
          >
            No sports selected yet. Onboarding saves your list here. Until then
            every listed sport is shown with its real board status.
          </p>
        ) : (
          <ul className="mt-4 flex flex-wrap gap-2">
            {selected.map((key) => (
              <li key={key}>
                <Link
                  href={`/pro/${key}/overview`}
                  className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white/80 hover:border-kos-gold/40 hover:text-white"
                >
                  {sportDisplayLabel(key)}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10" aria-labelledby="pro-boards-heading">
        <h2 id="pro-boards-heading" className="text-lg font-semibold">
          Board status
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {sportCards.map((board) => (
            <li
              key={board.sport}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
              data-testid={`board-status-${board.sport}`}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold">{board.label}</h3>
                <span
                  className={
                    board.kind === "coming_soon"
                      ? "rounded-full border border-amber-200/30 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-100/90"
                      : "rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white/70"
                  }
                >
                  {board.statusLabel}
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-white/65">
                {board.detail}
              </p>
              <Link
                href={board.href}
                className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-kos-gold hover:underline"
              >
                Open {board.label} overview
                {isFootballPublicFlagOff(board.sport) ? (
                  <span className="ml-2 text-[11px] font-semibold uppercase tracking-wide text-white/45">
                    {FOOTBALL_PUBLIC_NUMBERS_HEADING}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10" aria-labelledby="pro-insights-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="pro-insights-heading" className="text-lg font-semibold">
            Latest Insights
          </h2>
          <Link
            href="/insights"
            className="text-sm text-kos-gold hover:underline"
          >
            All Insights
          </Link>
        </div>
        {insights.length === 0 ? (
          <p
            className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-white/65"
            data-testid="pro-insights-empty"
          >
            No published Insights match your sports yet. Nothing is invented to
            fill this shelf.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3">
            {insights.map((note) => (
              <li
                key={note.slug}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
              >
                <p className="text-[11px] uppercase tracking-[0.14em] text-white/45">
                  {note.kind === "doctrine" ? "Doctrine" : "Desk note"} ·{" "}
                  {note.updatedAt}
                </p>
                <Link
                  href={note.href}
                  className="mt-1 inline-block text-base font-semibold text-kos-text hover:text-kos-gold"
                >
                  {note.title}
                </Link>
                <p className="mt-2 text-sm leading-6 text-white/65">
                  {note.bottomLine}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10" aria-labelledby="pro-account-heading">
        <h2 id="pro-account-heading" className="text-lg font-semibold">
          Account
        </h2>
        <p className="mt-2 text-sm text-white/65">
          Billing, cancel, and data requests live on your account pages.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/pro/tools/market-calculator"
            className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-sm hover:border-kos-gold/40"
            data-testid="pro-home-calculator-link"
          >
            Odds calculator
          </Link>
          <Link
            href={PRO_BILLING_HREF}
            className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-sm hover:border-kos-gold/40"
          >
            Billing & plan
          </Link>
          <Link
            href="/account"
            className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-sm hover:border-kos-gold/40"
          >
            Account settings
          </Link>
          <Link
            href="/pro/onboarding"
            className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-sm hover:border-kos-gold/40"
          >
            Preferences
          </Link>
          <Link
            href="/support"
            className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-sm hover:border-kos-gold/40"
          >
            Support
          </Link>
        </div>
      </section>

      <p className="mt-10 text-xs text-white/40">
        Listed sports: {SPORTS.map((s) => s.label).join(", ")}.
      </p>
    </main>
  );
}
