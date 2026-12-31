import Link from "next/link";
import EducationalMarketCalculator from "@/components/pro/EducationalMarketCalculator";
import WinterBasketballDesk from "@/components/pro/WinterBasketballDesk";
import {
  EDUCATIONAL_CALCULATOR_DISCLAIMER,
  EDUCATIONAL_CALCULATOR_LABEL,
} from "@/lib/market-calculator";
import { WINTER_BASKETBALL_DESKS } from "@/lib/winter-basketball-desk";

export const dynamic = "force-dynamic";

export default function NcaamCalculatorPage() {
  const desk = WINTER_BASKETBALL_DESKS.ncaam;
  return (
    <main
      id="main-content"
      className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-kos-gold">
        {EDUCATIONAL_CALCULATOR_LABEL} · {desk.sportLabel}
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-kos-text">
        CBB odds calculator
      </h1>
      <p className="mt-2 max-w-3xl text-sm text-kos-text/75">
        {EDUCATIONAL_CALCULATOR_DISCLAIMER} Works while the model service is
        offline because every price is user-entered.
      </p>
      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        <Link
          href={desk.overviewHref}
          className="font-medium text-kos-gold/90 hover:text-kos-gold"
        >
          ← CBB Overview
        </Link>
        <Link
          href="/pro/tools/market-calculator"
          className="font-medium text-kos-text/70 hover:text-kos-text"
        >
          Shared calculator
        </Link>
      </div>
      <div className="mt-6">
        <EducationalMarketCalculator sportLabel="College Basketball" />
      </div>
      <div className="mt-6">
        <WinterBasketballDesk desk={desk} />
      </div>
    </main>
  );
}
