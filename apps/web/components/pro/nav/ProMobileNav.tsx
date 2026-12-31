"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  FOOTBALL_PUBLIC_NUMBERS_HEADING,
  isCfbEdgeBoardCustomerEnabled,
  isNflEdgeBoardCustomerEnabled,
} from "@/lib/cfb-edge-board-public";
import { PRO_BILLING_HREF } from "@/lib/pro/billing-href";
import { SPORTS } from "@/lib/sports";

function footballNumbersParked(key: string): boolean {
  if (key === "nfl") return !isNflEdgeBoardCustomerEnabled();
  if (key === "cfb") return !isCfbEdgeBoardCustomerEnabled();
  return false;
}

export type ProNavLink = {
  href: string;
  label: string;
};

const DEFAULT_LINKS: ProNavLink[] = [
  { href: "/pro", label: "Pro home" },
  { href: "/pro/onboarding", label: "Preferences" },
  { href: "/account", label: "Account" },
  { href: "/insights", label: "Insights" },
  { href: PRO_BILLING_HREF, label: "Billing" },
  { href: "/support", label: "Support" },
  { href: "/methodology", label: "Methodology" },
];

export default function ProMobileNav({
  activeSport,
  extraLinks = DEFAULT_LINKS,
  showSports = true,
  menuTitle = "Pro menu",
  className = "md:hidden",
}: {
  activeSport?: string;
  extraLinks?: readonly ProNavLink[];
  showSports?: boolean;
  menuTitle?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const close = useCallback(() => {
    setOpen(false);
    queueMicrotask(() => buttonRef.current?.focus());
  }, []);

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusables = () =>
      panel?.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled]), select, textarea, input",
      ) ?? [];

    const first = focusables()[0];
    first?.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab") return;
      const items = [...focusables()];
      if (items.length === 0) return;
      const firstEl = items[0]!;
      const lastEl = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  return (
    <div className={className}>
      <button
        ref={buttonRef}
        type="button"
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-white/15 bg-white/5 text-kos-text hover:bg-white/10"
        aria-expanded={open}
        aria-controls="pro-mobile-drawer"
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
        <span aria-hidden className="flex flex-col gap-1.5">
          <span className="block h-0.5 w-5 bg-current" />
          <span className="block h-0.5 w-5 bg-current" />
          <span className="block h-0.5 w-5 bg-current" />
        </span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            className="absolute inset-0 bg-black/70"
            aria-label="Close menu overlay"
            onClick={close}
          />
          <div
            ref={panelRef}
            id="pro-mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="absolute right-0 top-0 flex h-full w-[min(20rem,88vw)] flex-col overflow-y-auto border-l border-white/10 bg-kos-black p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id={titleId} className="text-sm font-semibold text-kos-gold">
                {menuTitle}
              </h2>
              <button
                type="button"
                className="inline-flex min-h-11 items-center rounded-md border border-white/15 px-3 text-sm text-kos-text hover:bg-white/10"
                onClick={close}
              >
                Close
              </button>
            </div>

            <nav aria-label="Account" className="mt-6 flex flex-col gap-1">
              {extraLinks.map((link) => (
                <Link
                  key={`${link.label}-${link.href}`}
                  href={link.href}
                  onClick={close}
                  className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-kos-text/90 hover:bg-white/10"
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            {showSports ? (
              <nav aria-label="Sports" className="mt-6">
                <p className="px-3 text-[11px] uppercase tracking-[0.14em] text-white/45">
                  Sports
                </p>
                <ul className="mt-2 flex flex-col gap-1">
                  {SPORTS.map((s) => (
                    <li key={s.key}>
                      <Link
                        href={`/pro/${s.key}/overview`}
                        onClick={close}
                        aria-current={
                          activeSport === s.key ? "page" : undefined
                        }
                        className={
                          activeSport === s.key
                            ? "inline-flex min-h-11 w-full items-center rounded-md border border-kos-gold/45 bg-kos-gold/15 px-3 text-sm font-semibold text-kos-gold"
                            : "inline-flex min-h-11 w-full items-center rounded-md px-3 text-sm text-kos-text/80 hover:bg-white/10"
                        }
                      >
                        {s.label}
                        {footballNumbersParked(s.key) ? (
                          <span className="ml-2 text-[11px] font-semibold uppercase tracking-wide text-white/45">
                            {FOOTBALL_PUBLIC_NUMBERS_HEADING}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
