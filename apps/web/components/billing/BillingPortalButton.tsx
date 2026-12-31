"use client";

import { useState } from "react";

export default function BillingPortalButton({
  label = "Manage billing",
}: {
  label?: string;
}) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function openPortal() {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error || "Could not open billing portal");
        setLoading(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Could not open billing portal");
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void openPortal()}
        disabled={loading}
        className="rounded-2xl bg-kos-gold px-4 py-3 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-60"
      >
        {loading ? "Opening…" : label}
      </button>
      {error ? <p className="mt-2 text-xs text-red-400">{error}</p> : null}
    </div>
  );
}
