"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ACCOUNT_UNAVAILABLE_COPY,
  accountActionErrorMessage,
} from "@/lib/auth/account-unavailable";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setError(
          accountActionErrorMessage(
            res.status,
            "This link is invalid or has expired.",
          ),
        );
        setLoading(false);
        return;
      }
      setMessage(data.message || "Your password has been updated.");
    } catch {
      setError(ACCOUNT_UNAVAILABLE_COPY);
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#070A0F] text-gray-100 font-inter relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-44 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-kos-gold/12 blur-3xl animate-pulse-slow" />
        <div className="absolute inset-0 bg-linear-to-b from-black/60 via-transparent to-black/70" />
      </div>

      <main className="relative z-10 flex min-h-screen items-center justify-center px-5 py-16">
        <div className="w-full max-w-md">
          <div className="bg-black/30 border border-white/12 rounded-2xl p-8 backdrop-blur-xl shadow-xl">
            <div className="mb-8 text-center">
              <h1 className="text-4xl font-bebas tracking-tight text-kos-gold">
                Choose a new password
              </h1>
              <p className="mt-2 text-sm text-gray-400">
                Enter a new password of at least 8 characters.
              </p>
            </div>

            {error && (
              <div className="mb-4 rounded-lg bg-red-500/20 border border-red-500/50 p-3 text-sm text-red-300">
                {error}
              </div>
            )}
            {message && (
              <div className="mb-4 rounded-lg bg-kos-green/20 border border-kos-green/50 p-3 text-sm text-green-200">
                {message}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-gray-300 mb-2"
                >
                  New password
                </label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  className="w-full rounded-lg bg-white/5 border border-white/12 px-4 py-3 text-white placeholder-gray-500 focus:border-kos-gold/50 focus:outline-none focus:ring-2 focus:ring-kos-gold/20"
                  placeholder="At least 8 characters"
                />
              </div>
              <button
                type="submit"
                disabled={loading || !token}
                className="w-full rounded-xl bg-kos-gold px-6 py-3 font-bold text-black hover:brightness-110 transition shadow-lg shadow-kos-gold/25 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Updating..." : "Update password"}
              </button>
            </form>

            <div className="mt-6 text-center text-sm text-gray-400">
              <Link
                href="/auth/signin"
                className="text-kos-gold hover:text-kos-gold/80 font-semibold"
              >
                Back to sign in
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#070A0F] text-gray-400">
          Loading...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
