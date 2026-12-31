"use client";

import { useMemo, useState } from "react";
import {
  CALCULATOR_MARKETS,
  EDUCATIONAL_CALCULATOR_DISCLAIMER,
  EDUCATIONAL_CALCULATOR_LABEL,
  MARKET_SIDE_LABELS,
  compareTwoBooks,
  formatAmericanOddsDiff,
  formatFairAmerican,
  formatHoldPct,
  formatImpliedPct,
  formatImpliedProbDiffPp,
  formatSignedAmerican,
  parseAmericanOddsInput,
  twoWayMarket,
  type CalculatorMarket,
  type BetterSide,
} from "@/lib/market-calculator";

type BookFields = {
  label: string;
  sideA: string;
  sideB: string;
};

const EMPTY_BOOK: BookFields = { label: "", sideA: "", sideB: "" };

function formatBetterSideMargin(side: BetterSide): string {
  if (side.tied) {
    return "Tie — 0 American · 0.0 pp implied";
  }
  return `${formatAmericanOddsDiff(side.americanOddsDiff)} American · ${formatImpliedProbDiffPp(side.impliedProbDiffPp)} implied`;
}

function BookResult({
  title,
  sideALabel,
  sideBLabel,
  sideARaw,
  sideBRaw,
}: {
  title: string;
  sideALabel: string;
  sideBLabel: string;
  sideARaw: string;
  sideBRaw: string;
}) {
  const parsedA = parseAmericanOddsInput(sideARaw);
  const parsedB = parseAmericanOddsInput(sideBRaw);
  const bothEmpty = sideARaw.trim() === "" && sideBRaw.trim() === "";
  if (bothEmpty) {
    return (
      <p className="text-sm text-kos-text/60" data-testid={`${title}-empty`}>
        Enter both sides for {title} to see implied probability and vig removal.
      </p>
    );
  }
  if (!parsedA.ok) {
    return (
      <p
        className="text-sm text-amber-100/90"
        role="status"
        data-testid={`${title}-invalid`}
      >
        {parsedA.error}
      </p>
    );
  }
  if (!parsedB.ok) {
    return (
      <p
        className="text-sm text-amber-100/90"
        role="status"
        data-testid={`${title}-invalid`}
      >
        {parsedB.error}
      </p>
    );
  }
  const result = twoWayMarket(parsedA.price, parsedB.price);
  if (!result) {
    return (
      <p className="text-sm text-amber-100/90" role="status">
        Could not remove vig from those prices.
      </p>
    );
  }
  return (
    <dl
      className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm"
      data-testid={`${title}-result`}
    >
      <dt className="text-kos-text/60">{sideALabel} implied (with juice)</dt>
      <dd className="tabular-nums text-kos-text">
        {formatImpliedPct(result.impliedA)}
      </dd>
      <dt className="text-kos-text/60">{sideBLabel} implied (with juice)</dt>
      <dd className="tabular-nums text-kos-text">
        {formatImpliedPct(result.impliedB)}
      </dd>
      <dt className="text-kos-text/60">{sideALabel} no-vig</dt>
      <dd className="tabular-nums text-kos-text">
        {formatImpliedPct(result.noVigA)}
      </dd>
      <dt className="text-kos-text/60">{sideBLabel} no-vig</dt>
      <dd className="tabular-nums text-kos-text">
        {formatImpliedPct(result.noVigB)}
      </dd>
      <dt className="text-kos-text/60">{sideALabel} fair American</dt>
      <dd
        className="tabular-nums text-kos-text"
        data-testid={`${title}-fair-a`}
      >
        {formatFairAmerican(result.fairAmericanA)}
      </dd>
      <dt className="text-kos-text/60">{sideBLabel} fair American</dt>
      <dd
        className="tabular-nums text-kos-text"
        data-testid={`${title}-fair-b`}
      >
        {formatFairAmerican(result.fairAmericanB)}
      </dd>
      <dt className="text-kos-text/60">Hold (vig)</dt>
      <dd className="tabular-nums text-kos-text">
        {formatHoldPct(result.hold)}
      </dd>
    </dl>
  );
}

function OddsField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <label className="block text-sm" htmlFor={id}>
      <span className="text-kos-text/80">{label}</span>
      <input
        id={id}
        name={id}
        inputMode="numeric"
        autoComplete="off"
        placeholder="+100 or −110"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 min-h-11 w-full rounded-lg border border-white/12 bg-black/40 px-3 py-2 tabular-nums text-kos-text outline-none focus:border-kos-gold/50"
      />
    </label>
  );
}

export default function EducationalMarketCalculator({
  sportLabel,
}: {
  sportLabel?: string;
}) {
  const [market, setMarket] = useState<CalculatorMarket>("spread");
  const [bookA, setBookA] = useState<BookFields>({
    ...EMPTY_BOOK,
    label: "Book A",
  });
  const [bookB, setBookB] = useState<BookFields>({
    ...EMPTY_BOOK,
    label: "Book B",
  });

  const labels = MARKET_SIDE_LABELS[market];

  const compare = useMemo(() => {
    const parsedASideA = parseAmericanOddsInput(bookA.sideA);
    const parsedASideB = parseAmericanOddsInput(bookA.sideB);
    const parsedBSideA = parseAmericanOddsInput(bookB.sideA);
    const parsedBSideB = parseAmericanOddsInput(bookB.sideB);
    if (
      !parsedASideA.ok ||
      !parsedASideB.ok ||
      !parsedBSideA.ok ||
      !parsedBSideB.ok
    ) {
      return null;
    }
    return compareTwoBooks({
      market,
      bookA: {
        label: bookA.label.trim() || "Book A",
        sideA: parsedASideA.price,
        sideB: parsedASideB.price,
      },
      bookB: {
        label: bookB.label.trim() || "Book B",
        sideA: parsedBSideA.price,
        sideB: parsedBSideB.price,
      },
    });
  }, [bookA, bookB, market]);

  return (
    <section
      className="rounded-2xl border border-kos-gold/25 bg-black/30 p-5 sm:p-6"
      data-testid="educational-market-calculator"
      data-market={market}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="rounded-full border border-kos-gold/40 bg-kos-gold/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-kos-gold"
          data-testid="educational-label"
        >
          {EDUCATIONAL_CALCULATOR_LABEL}
        </span>
        {sportLabel ? (
          <span className="text-sm text-kos-text/60">{sportLabel}</span>
        ) : null}
      </div>
      <p className="mt-3 text-sm text-kos-text/80">
        {EDUCATIONAL_CALCULATOR_DISCLAIMER}
      </p>
      <p className="mt-2 text-xs text-kos-text/55">
        User-entered inputs. Spread, total, and moneyline use the same two-way
        American-odds math. Even money is +100.
      </p>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-kos-text">Market</legend>
        <div
          className="mt-2 grid grid-cols-3 gap-2"
          role="tablist"
          aria-label="Calculator market"
        >
          {CALCULATOR_MARKETS.map((key) => {
            const selected = market === key;
            const name =
              key === "spread"
                ? "Spread"
                : key === "total"
                  ? "Total"
                  : "Moneyline";
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setMarket(key)}
                className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                  selected
                    ? "border-kos-gold/50 bg-kos-gold/15 text-kos-gold"
                    : "border-white/12 bg-black/40 text-kos-text/80 hover:border-kos-gold/35"
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {(
          [
            ["book-a", "Book A", bookA, setBookA],
            ["book-b", "Book B", bookB, setBookB],
          ] as const
        ).map(([id, title, book, setBook]) => (
          <div
            key={id}
            className="rounded-xl border border-white/12 bg-black/40 p-4"
          >
            <label
              className="block text-sm font-semibold text-kos-text"
              htmlFor={`${id}-name`}
            >
              {title} name
              <input
                id={`${id}-name`}
                value={book.label}
                onChange={(e) => setBook({ ...book, label: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-white/12 bg-black/40 px-3 py-2 text-kos-text outline-none focus:border-kos-gold/50"
              />
            </label>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <OddsField
                id={`${id}-side-a`}
                label={`${title}: ${labels.sideA}`}
                value={book.sideA}
                onChange={(sideA) => setBook({ ...book, sideA })}
              />
              <OddsField
                id={`${id}-side-b`}
                label={`${title}: ${labels.sideB}`}
                value={book.sideB}
                onChange={(sideB) => setBook({ ...book, sideB })}
              />
            </div>
            <div className="mt-4">
              <BookResult
                title={id}
                sideALabel={labels.sideA}
                sideBLabel={labels.sideB}
                sideARaw={book.sideA}
                sideBRaw={book.sideB}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-xl border border-white/12 bg-black/40 p-4">
        <h3 className="text-sm font-semibold text-kos-gold">
          Two-book compare
        </h3>
        {compare ? (
          <dl
            className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2"
            data-testid="two-book-compare"
          >
            <dt className="text-kos-text/60">Better {labels.sideA}</dt>
            <dd className="tabular-nums text-kos-text">
              {compare.betterSideA.tied
                ? `Tie at ${formatSignedAmerican(compare.betterSideA.price)}`
                : `${compare.betterSideA.book} ${formatSignedAmerican(compare.betterSideA.price)}`}
            </dd>
            <dt className="text-kos-text/60">Better {labels.sideA} margin</dt>
            <dd
              className="tabular-nums text-kos-text"
              data-testid="margin-side-a"
            >
              {formatBetterSideMargin(compare.betterSideA)}
            </dd>
            <dt className="text-kos-text/60">Better {labels.sideB}</dt>
            <dd className="tabular-nums text-kos-text">
              {compare.betterSideB.tied
                ? `Tie at ${formatSignedAmerican(compare.betterSideB.price)}`
                : `${compare.betterSideB.book} ${formatSignedAmerican(compare.betterSideB.price)}`}
            </dd>
            <dt className="text-kos-text/60">Better {labels.sideB} margin</dt>
            <dd
              className="tabular-nums text-kos-text"
              data-testid="margin-side-b"
            >
              {formatBetterSideMargin(compare.betterSideB)}
            </dd>
            <dt className="text-kos-text/60">Lower hold</dt>
            <dd className="tabular-nums text-kos-text">
              {compare.lowerHoldBook.tied
                ? `Tie at ${formatHoldPct(compare.lowerHoldBook.hold)}`
                : `${compare.lowerHoldBook.book} ${formatHoldPct(compare.lowerHoldBook.hold)}`}
            </dd>
          </dl>
        ) : (
          <p
            className="mt-2 text-sm text-kos-text/60"
            data-testid="two-book-compare-empty"
          >
            Enter valid American odds on both books to compare. No live lines
            are filled in.
          </p>
        )}
      </div>
    </section>
  );
}
