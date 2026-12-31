import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  isSubscriptionEntitled,
  type SubscriptionEntitlementInput,
} from "@/lib/billing/entitlement";
import BillingPortalButton from "@/components/billing/BillingPortalButton";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";
import AccountUnavailableBanner from "@/components/account/AccountUnavailableBanner";
import { logError } from "@/lib/logger";
import {
  isAccountDatabaseUnavailable,
  logAccountDatabaseOutage,
} from "@/lib/auth/account-unavailable";

export const dynamic = "force-dynamic";

function formatDate(value: Date | null): string {
  if (!value) return "—";
  return value.toISOString().slice(0, 10);
}

type BillingUser = {
  email: string;
  role: SubscriptionEntitlementInput["role"];
  subscriptionStatus: SubscriptionEntitlementInput["subscriptionStatus"];
  subscriptionPlan: string | null;
  subscriptionEnd: Date | null;
  graceUntil: Date | null;
  billingDisputeOpen: boolean | null;
  cancelAtPeriodEnd: boolean | null;
  stripeCustomerId: string | null;
};

export default async function AccountBillingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/auth/signin?callbackUrl=/account/billing");
  }

  const params = await searchParams;
  let user: BillingUser | null = null;
  let dbAvailable = true;

  try {
    user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        email: true,
        role: true,
        subscriptionStatus: true,
        subscriptionPlan: true,
        subscriptionEnd: true,
        graceUntil: true,
        billingDisputeOpen: true,
        cancelAtPeriodEnd: true,
        stripeCustomerId: true,
      },
    });
  } catch (error) {
    if (isAccountDatabaseUnavailable(error)) {
      logAccountDatabaseOutage("account-billing", error);
      dbAvailable = false;
    } else {
      if (error instanceof Error) {
        logError(error, { surface: "account-billing" });
      }
      throw error;
    }
  }

  if (dbAvailable && !user) {
    redirect("/auth/signin?callbackUrl=/account/billing");
  }

  const entitled =
    user != null &&
    isSubscriptionEntitled({
      role: user.role,
      subscriptionStatus: user.subscriptionStatus,
      subscriptionEnd: user.subscriptionEnd,
      graceUntil: user.graceUntil,
      billingDisputeOpen: user.billingDisputeOpen ?? false,
    });

  return (
    <div className="min-h-screen bg-[#070A0F] text-gray-100 font-inter">
      <SiteHeader />
      <main id="main-content" className="mx-auto w-full max-w-2xl px-5 py-12">
        <Link
          href="/account"
          className="text-sm text-gray-400 hover:text-kos-gold transition"
        >
          ← Account
        </Link>
        <h1 className="mt-6 text-4xl font-bebas tracking-tight text-kos-gold">
          Billing
        </h1>

        {!dbAvailable || !user ? (
          <div className="mt-6">
            <AccountUnavailableBanner />
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm text-gray-400">{user.email}</p>

            {params.checkout === "success" && (
              <p className="mt-4 rounded-xl border border-kos-gold/30 bg-kos-gold/10 px-4 py-3 text-sm">
                Checkout completed. Entitlement updates when Stripe confirms the
                subscription (usually a few seconds).
              </p>
            )}

            <dl className="mt-8 space-y-3 rounded-2xl border border-white/12 bg-black/30 p-6 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-gray-400">Access</dt>
                <dd>{entitled ? "Pro" : "Free"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-400">Status</dt>
                <dd>{user.subscriptionStatus ?? "none"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-400">Plan</dt>
                <dd>{user.subscriptionPlan ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-400">Current period end</dt>
                <dd>{formatDate(user.subscriptionEnd)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-400">Grace until</dt>
                <dd>{formatDate(user.graceUntil)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-400">Cancel at period end</dt>
                <dd>{user.cancelAtPeriodEnd ? "Yes" : "No"}</dd>
              </div>
              {user.billingDisputeOpen && (
                <div className="flex justify-between gap-4 text-red-400">
                  <dt>Dispute</dt>
                  <dd>Open — Pro access revoked</dd>
                </div>
              )}
            </dl>

            <div className="mt-6 flex flex-wrap gap-3">
              {user.stripeCustomerId ? (
                <BillingPortalButton />
              ) : (
                <Link
                  href="/pricing"
                  className="rounded-2xl bg-kos-gold px-4 py-3 text-sm font-semibold text-black hover:brightness-110"
                >
                  Subscribe
                </Link>
              )}
              <Link
                href="/pricing"
                className="rounded-2xl border border-white/12 px-4 py-3 text-sm font-semibold hover:border-kos-gold/35"
              >
                View plans
              </Link>
              <Link
                href="/support"
                className="rounded-2xl border border-white/12 px-4 py-3 text-sm font-semibold hover:border-kos-gold/35"
              >
                Support
              </Link>
            </div>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
