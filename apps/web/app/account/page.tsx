import Link from "next/link";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";
import AccountUnavailableBanner from "@/components/account/AccountUnavailableBanner";
import AccountSettingsClient from "@/components/account/AccountSettingsClient";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { logError } from "@/lib/logger";
import {
  isAccountDatabaseUnavailable,
  logAccountDatabaseOutage,
} from "@/lib/auth/account-unavailable";
import { PRO_BILLING_HREF } from "@/lib/pro/billing-href";

export const dynamic = "force-dynamic";

export default async function AccountSettingsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/auth/signin?callbackUrl=/account");
  }

  let email = session.user.email ?? "";
  let dbAvailable = true;
  let user: { email: string } | null = null;

  try {
    user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true },
    });
  } catch (error) {
    if (isAccountDatabaseUnavailable(error)) {
      logAccountDatabaseOutage("account-settings", error);
      dbAvailable = false;
    } else {
      if (error instanceof Error) {
        logError(error, { surface: "account-settings" });
      }
      throw error;
    }
  }

  if (dbAvailable && !user) {
    redirect("/auth/signin?callbackUrl=/account");
  }
  if (user) {
    email = user.email;
  }

  return (
    <div className="min-h-screen bg-kos-black text-kos-text">
      <SiteHeader />
      <main id="main-content" className="mx-auto w-full max-w-2xl px-5 py-12">
        <h1 className="text-4xl font-extrabold tracking-tight">
          Account settings
        </h1>
        <p className="mt-2 text-sm text-white/65" data-testid="account-email">
          {dbAvailable && email ? email : "Signed in"}
        </p>

        {!dbAvailable ? (
          <div className="mt-6">
            <AccountUnavailableBanner />
          </div>
        ) : null}

        <nav
          aria-label="Account"
          className="mt-8 flex flex-wrap gap-3"
          data-testid="account-links"
        >
          <Link
            href="/pro"
            className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-sm hover:border-kos-gold/40"
          >
            Pro Dashboard
          </Link>
          <Link
            href={PRO_BILLING_HREF}
            className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-sm hover:border-kos-gold/40"
          >
            Billing & cancel
          </Link>
          <Link
            href="/pro/onboarding"
            className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-sm hover:border-kos-gold/40"
          >
            Preferences
          </Link>
          <Link
            href="/support"
            className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-sm hover:border-kos-gold/40"
          >
            Support
          </Link>
        </nav>

        <p className="mt-6 text-sm leading-6 text-white/65">
          To cancel a paid plan, open Billing and use the customer portal when
          it is available. Email Support if you cannot reach billing. Support
          does not invent a refund window.
        </p>

        <AccountSettingsClient disabled={!dbAvailable} />
      </main>
      <SiteFooter />
    </div>
  );
}
