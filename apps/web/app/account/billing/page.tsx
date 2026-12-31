import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isPaidEntitlementActive } from "@/lib/billing/entitlement";
import PortalButton from "@/components/billing/PortalButton";

export const dynamic = "force-dynamic";

function formatDate(value: Date | null): string {
  if (!value) return "—";
  return value.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/auth/signin?callbackUrl=/account/billing");
  }

  const params = await searchParams;
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      role: true,
      subscriptionStatus: true,
      subscriptionPlan: true,
      subscriptionEnd: true,
      subscriptionGraceUntil: true,
      stripeCustomerId: true,
    },
  });

  if (!user) {
    redirect("/auth/signin?callbackUrl=/account/billing");
  }

  const entitled = isPaidEntitlementActive(user);
  const statusLabel = user.subscriptionStatus ?? "None";

  return (
    <div className="min-h-screen bg-[#070A0F] text-gray-100 font-inter relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-44 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-kos-gold/12 blur-3xl" />
        <div className="absolute inset-0 bg-linear-to-b from-black/60 via-transparent to-black/70" />
      </div>

      <main className="relative z-10 mx-auto w-full max-w-3xl px-5 sm:px-6 pt-10 pb-16">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="px-4 py-2 rounded-xl bg-white/5 border border-white/12 hover:border-kos-gold/35 hover:bg-white/10 transition text-center font-semibold"
          >
            ← Home
          </Link>
          <Link
            href="/pricing"
            className="px-4 py-2 rounded-xl bg-white/5 border border-white/12 hover:border-kos-gold/35 hover:bg-white/10 transition text-center font-semibold"
          >
            Pricing
          </Link>
        </div>

        <h1 className="mt-10 text-4xl font-bebas tracking-tight text-kos-gold">
          Billing
        </h1>
        <p className="mt-2 text-sm text-gray-400">
          Manage your Kos Edge Pro subscription. Entitlement is decided on the
          server from your Stripe-backed status — never from a client flag.
        </p>

        {params.checkout === "success" && (
          <div className="mt-6 rounded-2xl border border-kos-gold/40 bg-kos-gold/10 p-4 text-sm">
            Checkout complete. If Pro is not open yet, wait a few seconds for
            the webhook to sync and refresh this page.
          </div>
        )}

        <div className="mt-8 rounded-3xl border border-white/12 bg-black/30 backdrop-blur-xl p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs uppercase tracking-wide text-gray-500">
                Status
              </div>
              <div className="mt-1 text-xl font-semibold">{statusLabel}</div>
            </div>
            <div
              className={[
                "rounded-full px-3 py-1 text-xs font-bold",
                entitled
                  ? "bg-kos-gold text-black"
                  : "bg-white/10 text-gray-300 border border-white/20",
              ].join(" ")}
            >
              {entitled ? "Pro access on" : "Pro access off"}
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-gray-500">Plan</dt>
              <dd className="mt-1">{user.subscriptionPlan ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Current period end</dt>
              <dd className="mt-1">{formatDate(user.subscriptionEnd)}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Grace until</dt>
              <dd className="mt-1">
                {formatDate(user.subscriptionGraceUntil)}
              </dd>
            </div>
            <div>
              <dt className="text-gray-500">Stripe customer</dt>
              <dd className="mt-1">
                {user.stripeCustomerId ? "Linked" : "Not linked"}
              </dd>
            </div>
          </dl>

          <div className="pt-2">
            <PortalButton disabled={!user.stripeCustomerId} />
            {!user.stripeCustomerId && (
              <p className="mt-2 text-xs text-gray-500">
                Subscribe from{" "}
                <Link href="/pricing" className="text-kos-gold hover:underline">
                  Pricing
                </Link>{" "}
                to create a billing account.
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
