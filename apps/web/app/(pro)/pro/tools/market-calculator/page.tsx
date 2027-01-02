import Link from "next/link";
import EducationalMarketCalculator from "@/components/pro/EducationalMarketCalculator";
import {
  EDUCATIONAL_CALCULATOR_DISCLAIMER,
  EDUCATIONAL_CALCULATOR_LABEL,
} from "@/lib/market-calculator";

export const dynamic = "force-dynamic";

export default function MarketCalculatorPage() {
  return (
    <main
      id="main-content"
      className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-kos-gold">
        {EDUCATIONAL_CALCULATOR_LABEL} · Pro tool
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-kos-text">
        Odds calculator
      </h1>
      <p className="mt-2 max-w-3xl text-sm text-kos-text/75">
        {EDUCATIONAL_CALCULATOR_DISCLAIMER} Spread, total, and moneyline are
        covered equally. This page does not call the model service.
      </p>
      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        <Link
          href="/pro/nba/calculator"
          className="font-medium text-kos-gold/90 hover:text-kos-gold"
        >
          NBA desk calculator
        </Link>
        <Link
          href="/pro/ncaam/calculator"
          className="font-medium text-kos-gold/90 hover:text-kos-gold"
        >
          CBB desk calculator
        </Link>
        <Link
          href="/methodology"
          className="font-medium text-kos-text/70 hover:text-kos-text"
        >
          Methodology
        </Link>
      </div>
      <div className="mt-6">
        <EducationalMarketCalculator />
      </div>
    </main>
  );
}
