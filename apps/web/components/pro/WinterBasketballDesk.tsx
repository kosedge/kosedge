import Link from "next/link";
import {
  WINTER_DESK_PRINCIPLE,
  type WinterBasketballDesk,
  type WinterDeskLink,
} from "@/lib/winter-basketball-desk";

function LinkList({
  title,
  links,
  testId,
}: {
  title: string;
  links: WinterDeskLink[];
  testId: string;
}) {
  return (
    <section
      className="rounded-2xl border border-white/12 bg-black/30 p-5"
      data-testid={testId}
    >
      <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-kos-gold">
        {title}
      </h3>
      <ul className="mt-3 space-y-3">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="font-semibold text-kos-text hover:text-kos-gold"
            >
              {link.label}
            </Link>
            <p className="mt-0.5 text-sm text-kos-text/65">{link.hint}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function WinterBasketballDesk({
  desk,
}: {
  desk: WinterBasketballDesk;
}) {
  return (
    <aside
      className="rounded-2xl border border-kos-gold/25 bg-kos-gold/5 p-5 sm:p-6"
      data-testid="winter-basketball-desk"
      data-sport={desk.sportKey}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-kos-gold">
        {desk.sportLabel} January desk
      </p>
      <p className="mt-2 text-sm text-kos-text/80">{WINTER_DESK_PRINCIPLE}</p>
      <p className="mt-2 text-sm text-kos-text/65">
        Boards stay honest-empty until a live as-of exists. The educational
        calculator uses prices you type.
      </p>
      <div className="mt-4">
        <Link
          href={desk.calculatorHref}
          className="inline-flex min-h-11 items-center rounded-xl border border-kos-gold/40 bg-kos-gold/15 px-4 py-2 text-sm font-semibold text-kos-gold hover:border-kos-gold/55"
        >
          Educational odds calculator →
        </Link>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <LinkList
          title="Cleared Insights"
          links={desk.insights}
          testId="winter-desk-insights"
        />
        <LinkList
          title="Methodology"
          links={desk.methodology}
          testId="winter-desk-methodology"
        />
        <LinkList
          title="Boards (not live quotes)"
          links={desk.boards}
          testId="winter-desk-boards"
        />
      </div>
    </aside>
  );
}
