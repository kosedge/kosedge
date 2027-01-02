import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  isPaidSubscriptionEntitled,
  isRoleEntitled,
  isSubscriptionEntitled,
  type SubscriptionEntitlementInput,
} from "@/lib/billing/entitlement";
import BillingPortalButton from "@/components/billing/BillingPortalButton";
import { BillingStatusPanel } from "@/components/billing/BillingStatusPanel";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";
import AccountUnavailableBanner from "@/components/account/AccountUnavailableBanner";
import { logError } from "@/lib/logger";
import {
  isAccountDatabaseUnavailable,
  logAccountDatabaseOutage,
} from "@/lib/auth/account-unavailable";
import { SubscriptionStatus } from "#prisma";

export const dynamic = "force-dynamic";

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

  const entitlementInput = user
    ? {
        role: user.role,
        subscriptionStatus: user.subscriptionStatus,
        subscriptionEnd: user.subscriptionEnd,
        graceUntil: user.graceUntil,
        billingDisputeOpen: user.billingDisputeOpen ?? false,
      }
    : null;
  const entitled =
    entitlementInput != null && isSubscriptionEntitled(entitlementInput);
  const paidEntitled =
    entitlementInput != null && isPaidSubscriptionEntitled(entitlementInput);
  const pastDue = user?.subscriptionStatus === SubscriptionStatus.PAST_DUE;
  const portalButton = user?.stripeCustomerId ? (
    <BillingPortalButton
      label={pastDue ? "Update payment method" : "Manage billing"}
    />
  ) : null;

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

            <BillingStatusPanel
              subscriptionStatus={user.subscriptionStatus}
              subscriptionPlan={user.subscriptionPlan}
              subscriptionEnd={user.subscriptionEnd}
              cancelAtPeriodEnd={user.cancelAtPeriodEnd ?? false}
              billingDisputeOpen={user.billingDisputeOpen ?? false}
              entitled={entitled}
              paidEntitled={paidEntitled}
              roleEntitled={isRoleEntitled(user.role)}
              portalAction={pastDue ? portalButton : null}
            />

            <div className="mt-6 flex flex-wrap gap-3">
              {user.stripeCustomerId ? (
                pastDue ? null : (
                  <BillingPortalButton />
                )
              ) : (
                <Link
                  href="/pricing"
                  className="rounded-2xl bg-kos-gold px-4 py-3 text-sm font-semibold text-black hover:brightness-110"
                >
                  View pricing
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
