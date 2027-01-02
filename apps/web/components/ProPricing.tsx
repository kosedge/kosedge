"use client";

import Link from "next/link";
import { useState } from "react";
import type { PublicPlan } from "@/lib/billing/plans";
import {
  FREE_PLAN,
  FREE_PLAN_FEATURES,
  formatPlanPrice,
  MONTHLY_PLAN,
  PRO_PLAN_FEATURES,
  WEEKLY_PLAN,
  YEARLY_PLAN,
  type PricingPlan,
} from "@/lib/config/pricing";

const CHECKOUT_UNAVAILABLE = "Paid checkout is not available.";

function goToUpgradeFlow(
  plan: PricingPlan,
  openAccessPreview: boolean,
  checkoutEnabled: boolean,
) {
  if (plan.id !== "free" && !checkoutEnabled) return;
  if (openAccessPreview) {
    window.location.href = "/pro";
    return;
  }
  if (plan.id === "free") {
    window.location.href = "/edge-board";
    return;
  }
  // Display-only path (no plans from the server): do not call a payment
  // provider. Checkout is the billed path when `plans` is passed in.
  window.location.href = "/auth/signup?callbackUrl=/pricing";
}

function PlanCard({
  plan,
  openAccessPreview,
  checkoutEnabled,
  onSelect,
  busy,
}: {
  plan: PublicPlan;
  openAccessPreview: boolean;
  checkoutEnabled: boolean;
  onSelect: (plan: PublicPlan) => void;
  busy: boolean;
}) {
  const cta = !checkoutEnabled
    ? CHECKOUT_UNAVAILABLE
    : openAccessPreview
      ? "Explore Pro"
      : plan.checkoutReady
        ? "Subscribe"
        : "Checkout not configured";

  return (
    <div
      className={[
        "relative rounded-3xl border backdrop-blur-xl p-6 sm:p-7 transition",
        plan.highlight
          ? "bg-black/45 border-kos-gold/40 shadow-lg shadow-kos-gold/20"
          : "bg-black/30 border-white/12",
      ].join(" ")}
    >
      {plan.badge && (
        <div
          className={[
            "absolute -top-3 left-6 rounded-full px-3 py-1 text-xs font-bold shadow-lg",
            plan.highlight
              ? "bg-kos-gold text-black shadow-kos-gold/30"
              : "bg-white/10 text-gray-300 border border-white/20",
          ].join(" ")}
        >
          {plan.badge}
        </div>
      )}

      <div className="text-sm text-gray-400">{plan.title}</div>

      <div className="mt-2 flex items-end gap-2">
        <div
          className="text-5xl font-bebas tracking-tight text-gray-100"
          data-testid={`plan-price-${plan.id}`}
        >
          {plan.displayPrice}
        </div>
        {plan.cadence && (
          <div className="pb-2 text-sm text-gray-400">{plan.cadence}</div>
        )}
      </div>

      <div className="mt-2 text-sm text-gray-300/80 leading-6">
        {plan.description}
      </div>

      <button
        type="button"
        disabled={
          !checkoutEnabled ||
          busy ||
          (!openAccessPreview && !plan.checkoutReady)
        }
        className={[
          "mt-6 w-full px-4 py-3 rounded-2xl font-semibold transition disabled:opacity-50",
          plan.highlight
            ? "bg-kos-gold text-black hover:brightness-110 shadow-lg shadow-kos-gold/25"
            : "bg-white/5 border border-white/12 hover:border-kos-gold/35 hover:bg-white/10",
        ].join(" ")}
        onClick={() => {
          if (checkoutEnabled) onSelect(plan);
        }}
      >
        {cta}
      </button>

      <div className="mt-3 text-xs text-gray-500">
        {checkoutEnabled
          ? "Cancel anytime • Instant access after Stripe confirms"
          : CHECKOUT_UNAVAILABLE}
      </div>
    </div>
  );
}

function DisplayPricing({
  openAccessPreview,
  checkoutEnabled,
}: {
  openAccessPreview: boolean;
  checkoutEnabled: boolean;
}) {
  const labelForPlan = (plan: PricingPlan): string => {
    if (plan.id !== "free" && !checkoutEnabled) return CHECKOUT_UNAVAILABLE;
    if (!openAccessPreview) {
      return plan.id === "free" ? "Go to Hub" : plan.cta;
    }
    return plan.id === "free" ? "Go to Hub" : "Explore Pro";
  };

  return (
    <>
      <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-5">
        {[FREE_PLAN, WEEKLY_PLAN, MONTHLY_PLAN].map((p) => (
          <div
            key={p.id}
            className={[
              "relative rounded-3xl border backdrop-blur-xl p-6 sm:p-7 transition",
              p.highlight
                ? "bg-black/45 border-kos-gold/40 shadow-lg shadow-kos-gold/20"
                : "bg-black/30 border-white/12",
            ].join(" ")}
          >
            {p.badge ? (
              <div
                className={[
                  "absolute -top-3 left-6 rounded-full px-3 py-1 text-xs font-bold shadow-lg",
                  p.highlight
                    ? "bg-kos-gold text-black shadow-kos-gold/30"
                    : "bg-white/10 text-gray-300 border border-white/20",
                ].join(" ")}
              >
                {p.badge}
              </div>
            ) : null}

            <div className="text-sm text-gray-400">{p.title}</div>

            <div className="mt-2 flex items-end gap-2">
              <div
                className="text-5xl font-bebas tracking-tight text-gray-100"
                data-testid={`plan-price-${p.id}`}
              >
                {formatPlanPrice(p)}
              </div>
              {p.cadence ? (
                <div className="pb-2 text-sm text-gray-400">{p.cadence}</div>
              ) : null}
            </div>

            <div className="mt-2 text-sm text-gray-300/80 leading-6">
              {p.blurb}
            </div>

            <button
              type="button"
              disabled={p.id !== "free" && !checkoutEnabled}
              className={[
                "mt-6 w-full px-4 py-3 rounded-2xl font-semibold transition disabled:opacity-50",
                p.highlight
                  ? "bg-kos-gold text-black hover:brightness-110 shadow-lg shadow-kos-gold/25"
                  : "bg-white/5 border border-white/12 hover:border-kos-gold/35 hover:bg-white/10",
              ].join(" ")}
              onClick={() =>
                goToUpgradeFlow(p, openAccessPreview, checkoutEnabled)
              }
            >
              {labelForPlan(p)}
            </button>
            {p.id === "free" ? (
              <p className="mt-2 text-xs text-gray-500">
                Explore the public desk before you upgrade.
              </p>
            ) : null}

            <div className="mt-3 text-xs text-gray-500">
              {p.id === "free"
                ? "No card required"
                : checkoutEnabled
                  ? "Cancel anytime • Instant access"
                  : CHECKOUT_UNAVAILABLE}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6">
        <div className="relative rounded-3xl border bg-black/50 border-kos-gold/50 backdrop-blur-xl p-7 shadow-xl shadow-kos-gold/25">
          {YEARLY_PLAN.badge ? (
            <div className="absolute -top-3 left-6 rounded-full bg-kos-gold text-black px-3 py-1 text-xs font-bold shadow-lg shadow-kos-gold/30">
              {YEARLY_PLAN.badge}
            </div>
          ) : null}

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <div className="text-sm text-gray-300/90">
                {YEARLY_PLAN.title}
              </div>

              <div className="mt-2 flex items-end gap-3">
                <div
                  className="text-6xl font-bebas tracking-tight text-kos-gold"
                  data-testid={`plan-price-${YEARLY_PLAN.id}`}
                >
                  {formatPlanPrice(YEARLY_PLAN)}
                </div>
                <div className="pb-2 text-sm text-gray-400">
                  {YEARLY_PLAN.cadence}
                </div>
              </div>

              <div className="mt-2 text-sm text-gray-200/80">
                {YEARLY_PLAN.blurb}
              </div>
            </div>

            <div className="w-full md:w-[320px]">
              <button
                type="button"
                disabled={!checkoutEnabled}
                className="w-full px-4 py-3 rounded-2xl font-semibold bg-kos-gold text-black hover:brightness-110 transition shadow-lg shadow-kos-gold/30 disabled:opacity-50"
                onClick={() =>
                  goToUpgradeFlow(
                    YEARLY_PLAN,
                    openAccessPreview,
                    checkoutEnabled,
                  )
                }
              >
                {labelForPlan(YEARLY_PLAN)}
              </button>

              <div className="mt-3 text-xs text-gray-500 text-center">
                Yearly Pro access.
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function ProPricingInner({
  openAccessPreview = false,
  plans,
  checkoutConfigured = false,
  checkoutEnabled = false,
}: {
  openAccessPreview?: boolean;
  plans?: PublicPlan[];
  checkoutConfigured?: boolean;
  checkoutEnabled?: boolean;
}) {
  const [error, setError] = useState("");
  const [busyPlan, setBusyPlan] = useState<string | null>(null);

  const checkoutPlans = plans && plans.length > 0 ? plans : null;
  const weekly = checkoutPlans?.find((p) => p.id === "weekly");
  const monthly = checkoutPlans?.find((p) => p.id === "monthly");
  const yearly = checkoutPlans?.find((p) => p.id === "yearly");
  const compact = [weekly, monthly].filter(Boolean) as PublicPlan[];

  async function startCheckout(plan: PublicPlan) {
    if (!checkoutEnabled) return;
    if (openAccessPreview) {
      window.location.href = "/pro";
      return;
    }

    let signedIn = false;
    try {
      const sessionRes = await fetch("/api/auth/session", {
        credentials: "same-origin",
      });
      const session = (await sessionRes.json()) as { user?: unknown };
      signedIn = Boolean(session?.user);
    } catch {
      signedIn = false;
    }

    if (!signedIn) {
      const callback = encodeURIComponent(`/pricing?plan=${plan.id}`);
      window.location.href = `/auth/signin?callbackUrl=${callback}`;
      return;
    }

    setError("");
    setBusyPlan(plan.id);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: plan.id }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error || "Checkout is not available");
        setBusyPlan(null);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Checkout is not available");
      setBusyPlan(null);
    }
  }

  return (
    <section className="w-full">
      <div className="text-center">
        <div className="text-sm text-gray-400">KosEdge Pricing</div>
        <h2 className="mt-2 text-4xl sm:text-5xl font-bebas tracking-tight text-kos-gold">
          Free public pages. Pro adds the odds calculator.
        </h2>
        <p className="mt-3 text-sm sm:text-base text-gray-200/80 max-w-3xl mx-auto leading-7">
          KosEdge is a multi-sport analytics and handicapping desk — Model, KEI,
          and Edge. Free gets you into the public board and Doctrine. Pro adds
          the educational odds calculator, which remembers your last inputs in
          this browser, plus billing and account pages.
        </p>
        <p className="mt-2 text-sm text-gray-400">
          No pick-selling. Process over vibes. Cancel anytime.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-3xl border border-white/12 bg-black/30 backdrop-blur-xl p-6 sm:p-7">
          <h3 className="text-lg font-semibold text-kos-text">Free</h3>
          <p className="mt-2 text-sm text-gray-300/80 leading-6">
            Start on the public surfaces. Learn how the desk thinks before you
            upgrade.
          </p>
          <ul className="mt-4 space-y-2 text-sm text-gray-200/85">
            {FREE_PLAN_FEATURES.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="text-kos-gold shrink-0">•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl border border-kos-gold/35 bg-kos-gold/5 backdrop-blur-xl p-6 sm:p-7">
          <h3 className="text-lg font-semibold text-kos-gold">Pro</h3>
          <p className="mt-2 text-sm text-gray-200/85 leading-6">
            What Pro includes today is listed below. Features marked Coming soon
            in the comparison table are not available yet.
          </p>
          <ul className="mt-4 space-y-2 text-sm text-gray-100/90">
            {PRO_PLAN_FEATURES.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="text-kos-gold shrink-0">•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {checkoutPlans ? (
        <>
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="relative rounded-3xl border bg-black/30 border-white/12 backdrop-blur-xl p-6 sm:p-7">
              <div className="absolute -top-3 left-6 rounded-full bg-white/10 text-gray-300 border border-white/20 px-3 py-1 text-xs font-bold">
                Start Here
              </div>
              <div className="text-sm text-gray-400">Free</div>
              <div
                className="mt-2 text-5xl font-bebas tracking-tight text-gray-100"
                data-testid="plan-price-free"
              >
                $0
              </div>
              <div className="mt-2 text-sm text-gray-300/80 leading-6">
                Public Edge Board, odds comparison, free Insights Doctrine, and
                limited weekly notes. No card required.
              </div>
              <Link
                href="/edge-board"
                className="mt-6 block w-full px-4 py-3 rounded-2xl font-semibold text-center bg-white/5 border border-white/12 hover:border-kos-gold/35 hover:bg-white/10 transition"
              >
                Go to Hub
              </Link>
              <p className="mt-2 text-xs text-gray-500">
                Explore the public desk before you upgrade.
              </p>
              <div className="mt-3 text-xs text-gray-500">No card required</div>
            </div>

            {compact.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                openAccessPreview={openAccessPreview}
                checkoutEnabled={checkoutEnabled}
                onSelect={startCheckout}
                busy={busyPlan === plan.id}
              />
            ))}
          </div>

          {yearly && (
            <div className="mt-6">
              <div className="relative rounded-3xl border bg-black/50 border-kos-gold/50 backdrop-blur-xl p-7 shadow-xl shadow-kos-gold/25">
                {yearly.badge ? (
                  <div className="absolute -top-3 left-6 rounded-full bg-kos-gold text-black px-3 py-1 text-xs font-bold shadow-lg shadow-kos-gold/30">
                    {yearly.badge}
                  </div>
                ) : null}
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                  <div>
                    <div className="text-sm text-gray-300/90">
                      {yearly.title}
                    </div>
                    <div className="mt-2 flex items-end gap-3">
                      <div
                        className="text-6xl font-bebas tracking-tight text-kos-gold"
                        data-testid={`plan-price-${yearly.id}`}
                      >
                        {yearly.displayPrice}
                      </div>
                      <div className="pb-2 text-sm text-gray-400">
                        {yearly.cadence}
                      </div>
                    </div>
                    <div className="mt-2 text-sm text-gray-200/80">
                      {yearly.description}
                    </div>
                  </div>
                  <div className="w-full md:w-[320px]">
                    <button
                      type="button"
                      disabled={
                        !checkoutEnabled ||
                        Boolean(busyPlan) ||
                        (!openAccessPreview && !yearly.checkoutReady)
                      }
                      className="w-full px-4 py-3 rounded-2xl font-semibold bg-kos-gold text-black hover:brightness-110 transition shadow-lg shadow-kos-gold/30 disabled:opacity-50"
                      onClick={() => startCheckout(yearly)}
                    >
                      {!checkoutEnabled
                        ? CHECKOUT_UNAVAILABLE
                        : openAccessPreview
                          ? "Explore Pro"
                          : yearly.checkoutReady
                            ? "Subscribe"
                            : "Checkout not configured"}
                    </button>
                    <div className="mt-3 text-xs text-gray-500 text-center">
                      Yearly Pro access.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {error ? (
            <p className="mt-4 text-center text-sm text-red-400">{error}</p>
          ) : null}

          {checkoutEnabled && !checkoutConfigured && !openAccessPreview ? (
            <p className="mt-4 text-center text-xs text-gray-500">
              Paid checkout is test-mode only and stays closed until Stripe
              price IDs are set by the owner.
            </p>
          ) : null}
        </>
      ) : (
        <DisplayPricing
          openAccessPreview={openAccessPreview}
          checkoutEnabled={checkoutEnabled}
        />
      )}

      <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs text-gray-500">
        <Link href="/methodology" className="hover:text-gray-300 transition">
          View methodology
        </Link>
        <span className="opacity-40">•</span>
        <Link href="/edge-board" className="hover:text-gray-300 transition">
          See sample Edge Board
        </Link>
        <span className="opacity-40">•</span>
        <Link
          href="/insights/doctrine"
          className="hover:text-gray-300 transition"
        >
          Insights Doctrine
        </Link>
        {checkoutPlans ? (
          <>
            <span className="opacity-40">•</span>
            <Link
              href="/account/billing"
              className="hover:text-gray-300 transition"
            >
              Manage billing
            </Link>
          </>
        ) : null}
      </div>
    </section>
  );
}

export default function ProPricing(props: {
  openAccessPreview?: boolean;
  plans?: PublicPlan[];
  checkoutConfigured?: boolean;
  checkoutEnabled?: boolean;
}) {
  return <ProPricingInner {...props} />;
}
