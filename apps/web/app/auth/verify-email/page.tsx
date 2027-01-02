"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ACCOUNT_UNAVAILABLE_COPY,
  accountActionErrorMessage,
} from "@/lib/auth/account-unavailable";

function VerifyEmailForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(token));
  const missingTokenError = token ? "" : "This link is invalid or has expired.";
  const displayError = error || missingTokenError;

  useEffect(() => {
    if (!token) return;

    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch("/api/auth/verify-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const data = (await res.json()) as { message?: string; error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setError(
            accountActionErrorMessage(
              res.status,
              "This link is invalid or has expired.",
            ),
          );
        } else {
          setMessage(data.message || "Your email has been verified.");
        }
      } catch {
        if (!cancelled) setError(ACCOUNT_UNAVAILABLE_COPY);
      }
      if (!cancelled) setLoading(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-[#070A0F] text-gray-100 font-inter relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-44 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-kos-gold/12 blur-3xl animate-pulse-slow" />
        <div className="absolute inset-0 bg-linear-to-b from-black/60 via-transparent to-black/70" />
      </div>

      <main className="relative z-10 flex min-h-screen items-center justify-center px-5 py-16">
        <div className="w-full max-w-md">
          <div className="bg-black/30 border border-white/12 rounded-2xl p-8 backdrop-blur-xl shadow-xl text-center">
            <h1 className="text-4xl font-bebas tracking-tight text-kos-gold mb-4">
              Verify email
            </h1>
            {loading && <p className="text-sm text-gray-400">Verifying…</p>}
            {displayError && (
              <div className="mb-4 rounded-lg bg-red-500/20 border border-red-500/50 p-3 text-sm text-red-300">
                {displayError}
              </div>
            )}
            {message && (
              <div className="mb-4 rounded-lg bg-kos-green/20 border border-kos-green/50 p-3 text-sm text-green-200">
                {message}
              </div>
            )}
            <Link
              href="/auth/signin"
              className="text-kos-gold hover:text-kos-gold/80 font-semibold text-sm"
            >
              Back to sign in
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#070A0F] text-gray-400">
          Loading...
        </div>
      }
    >
      <VerifyEmailForm />
    </Suspense>
  );
}
