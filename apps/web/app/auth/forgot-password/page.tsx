"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ACCOUNT_UNAVAILABLE_COPY,
  accountActionErrorMessage,
} from "@/lib/auth/account-unavailable";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (res.status === 429) {
        setError(data.message || data.error || "Too many requests.");
        setLoading(false);
        return;
      }
      if (!res.ok && res.status !== 200) {
        setError(
          accountActionErrorMessage(
            res.status,
            data.error || "Request failed. Please try again.",
          ),
        );
        setLoading(false);
        return;
      }
      setMessage(
        data.message ||
          "If an account exists for that email, we sent reset instructions.",
      );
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
                Reset password
              </h1>
              <p className="mt-2 text-sm text-gray-400">
                Enter your email. We will send a link if an account exists.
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
                  htmlFor="email"
                  className="block text-sm font-medium text-gray-300 mb-2"
                >
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full rounded-lg bg-white/5 border border-white/12 px-4 py-3 text-white placeholder-gray-500 focus:border-kos-gold/50 focus:outline-none focus:ring-2 focus:ring-kos-gold/20"
                  placeholder="you@example.com"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-kos-gold px-6 py-3 font-bold text-black hover:brightness-110 transition shadow-lg shadow-kos-gold/25 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Sending..." : "Send reset link"}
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
