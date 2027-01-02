import UpgradeCta from "@/components/subscription/UpgradeCta";
import {
  SAMPLE_DATA_DISCLAIMER,
  SAMPLE_DATA_LABEL,
  SAMPLE_PREVIEW_ROWS,
} from "@/lib/config/subscription-value";

export default function ProductPreview({
  compact = false,
  showUpgrade = true,
}: {
  compact?: boolean;
  showUpgrade?: boolean;
}) {
  return (
    <section
      id="sample-preview"
      data-testid="product-preview"
      className={[
        "relative overflow-hidden rounded-2xl border border-white/12 bg-black/40 backdrop-blur-xl",
        compact ? "p-4 sm:p-5" : "p-5 sm:p-6",
      ].join(" ")}
    >
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
        aria-hidden="true"
      >
        <span className="select-none font-bebas text-6xl tracking-[0.2em] text-kos-gold/10 rotate-[-18deg] sm:text-7xl">
          {SAMPLE_DATA_LABEL}
        </span>
      </div>

      <div className="relative">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              className={[
                "font-bebas tracking-tight text-kos-gold",
                compact ? "text-2xl" : "text-3xl",
              ].join(" ")}
            >
              Product preview
            </h2>
            <p className="mt-1 text-xs leading-5 text-gray-400">
              Layout only. Fictional teams. No live numbers.
            </p>
          </div>
          <p
            data-testid="sample-data-label"
            role="note"
            className="rounded-full border border-kos-gold/40 bg-kos-gold/15 px-3 py-1 text-xs font-bold uppercase tracking-wide text-kos-gold"
          >
            {SAMPLE_DATA_LABEL}
          </p>
        </div>

        <p className="relative mt-3 text-sm leading-6 text-gray-200/85">
          {SAMPLE_DATA_DISCLAIMER}
        </p>

        <div className="relative mt-4 overflow-x-auto rounded-xl border border-white/10">
          <table className="min-w-full text-sm">
            <caption className="sr-only">{SAMPLE_DATA_DISCLAIMER}</caption>
            <thead className="bg-white/5 text-xs uppercase tracking-wide text-gray-400">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Matchup
                </th>
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Market
                </th>
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Sample line
                </th>
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Sample model
                </th>
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Sample edge
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {SAMPLE_PREVIEW_ROWS.map((row) => (
                <tr key={row.id} data-sample-row={row.id}>
                  <th
                    scope="row"
                    className="px-3 py-2 text-left font-medium text-gray-100"
                  >
                    {row.matchup}
                  </th>
                  <td className="px-3 py-2 text-gray-300">{row.market}</td>
                  <td className="px-3 py-2 text-gray-200">{row.sampleLine}</td>
                  <td className="px-3 py-2 text-gray-200">{row.sampleModel}</td>
                  <td className="px-3 py-2 text-gray-200">{row.sampleEdge}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {showUpgrade ? (
          <div className="relative mt-4">
            <UpgradeCta intent="learn" variant="inline" showFreeLink />
          </div>
        ) : null}
      </div>
    </section>
  );
}
