import Link from "next/link";
import type { ReactNode } from "react";

const NAV = [
  { href: "/pro/retention", label: "Desk" },
  { href: "/pro/retention/watchlist", label: "Watchlist" },
  { href: "/pro/retention/alerts", label: "Alerts" },
  { href: "/pro/retention/preferences", label: "Preferences" },
  { href: "/pro/retention/report", label: "Weekly report" },
];

export default function RetentionShell({
  children,
  current,
}: {
  children: ReactNode;
  current?: string;
}) {
  return (
    <div className="min-h-screen bg-[#070A0F] text-kos-text">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-kos-gold">
              Pro · Retention
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              Come back for your board
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-kos-text/70">
              Watch teams and games, configure alerts, save preferences, and
              read a weekly report in-app. Your watchlist is saved to your
              account. Alerts are not sent yet: nothing is emailed, pushed, or
              texted (delivery is no-op).
            </p>
          </div>
          <Link
            href="/pro/welcome"
            className="rounded-xl border border-kos-border bg-kos-surface/40 px-4 py-2 text-sm hover:border-kos-gold/40"
          >
            ← Pro
          </Link>
        </div>

        <nav
          className="mb-6 flex flex-wrap gap-2"
          aria-label="Retention sections"
        >
          {NAV.map((item) => {
            const active = current === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full border px-3 py-1.5 text-sm ${
                  active
                    ? "border-kos-gold/50 bg-kos-gold/15 text-kos-gold"
                    : "border-kos-border bg-kos-surface/30 text-kos-text/80 hover:border-kos-gold/30"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {children}
      </div>
    </div>
  );
}
