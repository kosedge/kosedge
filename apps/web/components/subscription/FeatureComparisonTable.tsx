import Link from "next/link";
import UpgradeCta from "@/components/subscription/UpgradeCta";
import {
  featuredSubscriptionFeatures,
  featureHref,
  planCellLabel,
  SUBSCRIPTION_FEATURES,
  type PlanCell,
  type SubscriptionFeature,
} from "@/lib/config/subscription-value";

function CellMark({ cell }: { cell: PlanCell }) {
  const label = planCellLabel(cell);
  const isSoon = cell === "coming_soon";
  return (
    <span
      data-plan-cell={cell}
      className={[
        "inline-flex items-center justify-center rounded-full px-2.5 py-1 text-xs font-semibold",
        cell === "included"
          ? "bg-kos-gold/15 text-kos-gold"
          : cell === "teaser"
            ? "bg-white/10 text-gray-200"
            : isSoon
              ? "bg-white/5 text-gray-400 ring-1 ring-white/15"
              : "text-gray-500",
      ].join(" ")}
    >
      {label}
    </span>
  );
}

function FeatureRow({ feature }: { feature: SubscriptionFeature }) {
  const href = featureHref(feature);
  return (
    <tr data-feature-id={feature.id} data-availability={feature.availability}>
      <th scope="row" className="px-4 py-3 text-left font-medium text-gray-100">
        <Link href={href} className="hover:text-kos-gold">
          {feature.name}
        </Link>
        {feature.availability === "coming_soon" ? (
          <span
            data-testid={`coming-soon-${feature.id}`}
            className="ml-2 inline-flex rounded-full bg-white/8 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400"
          >
            Coming soon
          </span>
        ) : null}
        <div className="mt-1 text-xs font-normal leading-5 text-gray-400">
          {feature.description}
        </div>
      </th>
      <td className="px-4 py-3 text-center">
        <CellMark cell={feature.free} />
      </td>
      <td className="px-4 py-3 text-center">
        <CellMark cell={feature.pro} />
      </td>
    </tr>
  );
}

export default function FeatureComparisonTable({
  featuredOnly = false,
  showUpgrade = true,
  upgradeIntent = "learn",
}: {
  featuredOnly?: boolean;
  showUpgrade?: boolean;
  upgradeIntent?: "learn" | "upgrade";
}) {
  const rows = featuredOnly
    ? featuredSubscriptionFeatures()
    : [...SUBSCRIPTION_FEATURES];

  return (
    <section
      id="subscription-compare"
      data-testid="feature-comparison-table"
      className="w-full"
    >
      <div className="text-center">
        <h2 className="text-3xl font-bebas tracking-tight text-kos-gold sm:text-4xl">
          What is free. What Pro unlocks.
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-gray-300/85">
          Each row is a real page and its real gate. Coming soon means the route
          exists but is not a live product — NFL stays NO-GO.
        </p>
      </div>

      <div className="mt-6 overflow-x-auto rounded-2xl border border-white/12 bg-black/35">
        <table className="min-w-full text-sm">
          <caption className="sr-only">
            Free versus Pro feature comparison
          </caption>
          <thead className="border-b border-white/10 bg-white/5 text-xs uppercase tracking-wide text-gray-400">
            <tr>
              <th scope="col" className="px-4 py-3 text-left font-semibold">
                Feature
              </th>
              <th scope="col" className="px-4 py-3 text-center font-semibold">
                Free
              </th>
              <th scope="col" className="px-4 py-3 text-center font-semibold">
                Pro
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/8">
            {rows.map((feature) => (
              <FeatureRow key={feature.id} feature={feature} />
            ))}
          </tbody>
        </table>
      </div>

      {showUpgrade ? (
        <div className="mt-6">
          <UpgradeCta intent={upgradeIntent} variant="banner" showFreeLink />
        </div>
      ) : null}
    </section>
  );
}
