"use client";

import { useState } from "react";

export default function PortalButton({ disabled }: { disabled: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function openPortal() {
    setError("");
    setPending(true);
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error || "Billing portal is unavailable");
        setPending(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Billing portal is unavailable");
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        disabled={disabled || pending}
        onClick={() => void openPortal()}
        className="w-full sm:w-auto px-5 py-3 rounded-2xl font-semibold bg-kos-gold text-black hover:brightness-110 transition shadow-lg shadow-kos-gold/25 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {pending ? "Opening portal…" : "Manage billing"}
      </button>
      {error ? (
        <p className="mt-2 text-xs text-red-300" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
