"use client";

import { useState } from "react";
import type { PlanKey } from "@/lib/billing/plan-types";

export default function CheckoutButton({
  planKey,
  configured,
  signedIn,
  openAccessPreview,
  highlight,
  label,
}: {
  planKey: PlanKey;
  configured: boolean;
  signedIn: boolean;
  openAccessPreview: boolean;
  highlight: boolean;
  label: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const className = [
    "mt-6 w-full px-4 py-3 rounded-2xl font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed",
    highlight
      ? "bg-kos-gold text-black hover:brightness-110 shadow-lg shadow-kos-gold/25"
      : "bg-white/5 border border-white/12 hover:border-kos-gold/35 hover:bg-white/10",
  ].join(" ");

  async function startCheckout() {
    if (openAccessPreview) {
      window.location.href = "/pro/welcome";
      return;
    }
    if (!configured) return;
    if (!signedIn) {
      window.location.href = `/auth/signin?callbackUrl=${encodeURIComponent("/pricing")}`;
      return;
    }

    setError("");
    setPending(true);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planKey }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error || "Checkout is unavailable");
        setPending(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Checkout is unavailable");
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={className}
        disabled={pending || (!openAccessPreview && !configured)}
        onClick={() => void startCheckout()}
      >
        {pending ? "Redirecting…" : label}
      </button>
      {error ? (
        <p className="mt-2 text-xs text-red-300" role="alert">
          {error}
        </p>
      ) : null}
      {!configured && !openAccessPreview ? (
        <p className="mt-2 text-xs text-gray-500">
          Plan id not configured yet.
        </p>
      ) : null}
    </>
  );
}
