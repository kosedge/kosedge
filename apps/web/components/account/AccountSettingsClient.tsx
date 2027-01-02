"use client";

import { useState } from "react";
import {
  ACCOUNT_UNAVAILABLE_COPY,
  accountActionErrorMessage,
} from "@/lib/auth/account-unavailable";

type RequestKind = "export" | "delete";

export default function AccountSettingsClient({
  disabled = false,
}: {
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState<RequestKind | null>(null);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const submit = async (type: RequestKind) => {
    setError("");
    setMessage("");
    setBusy(type);
    try {
      const res = await fetch("/api/account/data-request", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          type === "delete" ? { type, confirmPassword: password } : { type },
        ),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(
          accountActionErrorMessage(
            res.status,
            "Request failed. Please try again.",
          ),
        );
        return;
      }
      setMessage(
        data.message ||
          (type === "export"
            ? "Export request received."
            : "Delete request received."),
      );
    } catch {
      setError(ACCOUNT_UNAVAILABLE_COPY);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section
      className="mt-8 rounded-2xl border border-white/12 bg-black/30 p-6"
      data-testid="account-data-requests"
    >
      <h2 className="text-lg font-semibold">Your data</h2>
      <p className="mt-2 text-sm leading-6 text-white/65">
        Export and delete requests are recorded as received. Fulfillment is not
        implemented in this draft. We never list other accounts here.
      </p>
      {error ? (
        <p className="mt-3 text-sm text-red-300" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-3 text-sm text-green-200" role="status">
          {message}
        </p>
      ) : null}
      <div className="mt-4">
        <label
          htmlFor="account-confirm-password"
          className="block text-sm font-medium text-white/80"
        >
          Password
        </label>
        <input
          id="account-confirm-password"
          type="password"
          name="password"
          autoComplete="current-password"
          disabled={disabled || busy !== null}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="mt-1 min-h-11 w-full max-w-sm rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={disabled || busy !== null}
          onClick={() => void submit("export")}
          className="inline-flex min-h-11 items-center rounded-xl border border-white/12 px-4 text-sm font-semibold hover:border-kos-gold/35 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy === "export" ? "Submitting…" : "Request export"}
        </button>
        <button
          type="button"
          disabled={disabled || busy !== null}
          onClick={() => void submit("delete")}
          className="inline-flex min-h-11 items-center rounded-xl border border-white/12 px-4 text-sm font-semibold hover:border-kos-gold/35 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy === "delete" ? "Submitting…" : "Request delete"}
        </button>
      </div>
    </section>
  );
}
