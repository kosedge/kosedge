import Link from "next/link";
import {
  FREE_DESK_HREF,
  FREE_DESK_LABEL,
  UPGRADE_LEARN_HREF,
  UPGRADE_LEARN_LABEL,
  UPGRADE_PAYWALL_LABEL,
} from "@/lib/config/subscription-value";

export type UpgradeCtaIntent = "learn" | "upgrade";
export type UpgradeCtaVariant = "banner" | "inline" | "compact";

export default function UpgradeCta({
  intent = "learn",
  variant = "banner",
  showFreeLink = false,
}: {
  intent?: UpgradeCtaIntent;
  variant?: UpgradeCtaVariant;
  showFreeLink?: boolean;
}) {
  const href = UPGRADE_LEARN_HREF;
  const label =
    intent === "upgrade" ? UPGRADE_PAYWALL_LABEL : UPGRADE_LEARN_LABEL;

  if (variant === "compact") {
    return (
      intent === "upgrade" ? (
        <span
          data-testid="upgrade-cta"
          data-cta-intent={intent}
          className="text-sm font-semibold text-kos-gold"
        >
          {label}
        </span>
      ) : (
        <Link
          href={href}
          data-testid="upgrade-cta"
          data-cta-intent={intent}
          className="text-sm font-semibold text-kos-gold hover:underline"
        >
          {label} →
        </Link>
      )
    );
  }

  if (variant === "inline") {
    return (
      <div
        className="flex flex-wrap items-center gap-3"
        data-testid="upgrade-cta"
        data-cta-intent={intent}
      >
        {intent === "upgrade" ? (
          <span className="inline-flex rounded-xl border border-kos-gold/30 px-5 py-3 text-sm font-semibold text-kos-gold">
            {label}
          </span>
        ) : (
          <Link
            href={href}
            className="inline-flex rounded-xl bg-kos-gold px-5 py-3 text-sm font-semibold text-black hover:brightness-110"
          >
            {label}
          </Link>
        )}
        {showFreeLink ? (
          <Link
            href={FREE_DESK_HREF}
            className="text-sm font-semibold text-gray-300 hover:text-kos-gold"
          >
            {FREE_DESK_LABEL}
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <section
      data-testid="upgrade-cta"
      data-cta-intent={intent}
      className="rounded-2xl border border-kos-gold/30 bg-kos-gold/5 p-6"
    >
      <h2 className="text-lg font-semibold text-kos-gold">
        {intent === "upgrade" ? "Pro tools" : "Free vs Pro"}
      </h2>
      <p className="mt-2 text-sm leading-6 text-gray-200/85">
        {intent === "upgrade"
          ? "Public boards, odds, and Doctrine stay free. Pro adds the educational odds calculator."
          : "See exactly which routes stay free, which Pro unlocks, and which are Coming soon."}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {intent === "upgrade" ? (
          <span className="inline-flex rounded-xl border border-kos-gold/30 px-5 py-3 text-sm font-semibold text-kos-gold">
            {label}
          </span>
        ) : (
          <Link
            href={href}
            className="inline-flex rounded-xl bg-kos-gold px-5 py-3 text-sm font-semibold text-black hover:brightness-110"
          >
            {label}
          </Link>
        )}
        {showFreeLink ? (
          <Link
            href={FREE_DESK_HREF}
            className="inline-flex rounded-xl border border-white/15 bg-black/30 px-5 py-3 text-sm font-semibold text-white hover:border-kos-gold/35"
          >
            {FREE_DESK_LABEL}
          </Link>
        ) : null}
      </div>
    </section>
  );
}
