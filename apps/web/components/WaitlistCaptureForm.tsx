"use client";

import { useState, type FormEvent } from "react";
import {
  WAITLIST_CLOSED_MESSAGE,
  WAITLIST_CONSENT_LABEL,
  WAITLIST_FOUNDING_MEMBER_LABEL,
  WAITLIST_PRIVACY_NOTICE_HEADING,
  WAITLIST_PRIVACY_NOTICE_SHORT,
} from "@/lib/waitlist/privacy";

type FormState = "idle" | "submitting" | "success" | "error";

export type WaitlistCaptureFormProps = {
  /**
   * Must be passed explicitly by a future mount. Defaults false so an accidental
   * import cannot POST. Server flag still 404s the API when capture is off.
   */
  enabled?: boolean;
  source?: string;
};

export default function WaitlistCaptureForm({
  enabled = false,
  source = "component",
}: WaitlistCaptureFormProps) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [foundingMemberInterest, setFoundingMemberInterest] = useState(false);
  const [consent, setConsent] = useState(false);
  const [company, setCompany] = useState("");
  const [state, setState] = useState<FormState>("idle");
  const [message, setMessage] = useState("");

  if (!enabled) {
    return (
      <section
        aria-label="Waitlist closed"
        className="rounded-2xl border border-white/12 bg-black/30 p-6 backdrop-blur-xl"
      >
        <h2 className="text-2xl font-bebas tracking-tight text-kos-gold">
          Waitlist
        </h2>
        <p className="mt-2 text-sm text-white/70">{WAITLIST_CLOSED_MESSAGE}</p>
      </section>
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("submitting");
    setMessage("");

    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          name: name.trim() || undefined,
          foundingMemberInterest,
          consent,
          company,
          source,
        }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setState("error");
        setMessage(data.error || "Could not join the waitlist.");
        return;
      }
      setState("success");
      setMessage(
        data.message ||
          "If that address is new, it is on the waitlist as pending confirmation.",
      );
    } catch {
      setState("error");
      setMessage("Could not join the waitlist. Try again later.");
    }
  }

  return (
    <section
      aria-label="Launch waitlist"
      className="rounded-2xl border border-white/12 bg-black/30 p-6 backdrop-blur-xl sm:p-8"
    >
      <h2 className="text-3xl font-bebas tracking-tight text-kos-gold">
        Join the waitlist
      </h2>
      <p className="mt-2 text-sm text-white/70">
        Launch interest only. No charge, no account, no founding-member purchase
        on this form.
      </p>

      {state === "success" ? (
        <p className="mt-6 rounded-lg border border-kos-green/40 bg-kos-green/10 p-3 text-sm text-white/90">
          {message}
        </p>
      ) : (
        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          <div
            aria-hidden="true"
            className="absolute -left-[9999px] h-0 w-0 overflow-hidden"
          >
            <label htmlFor="waitlist-company">Company</label>
            <input
              id="waitlist-company"
              name="company"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={company}
              onChange={(event) => setCompany(event.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="waitlist-email"
              className="block text-sm font-medium text-gray-300 mb-2"
            >
              Email
            </label>
            <input
              id="waitlist-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-lg bg-white/5 border border-white/12 px-4 py-3 text-white placeholder-gray-500 focus:border-kos-gold/50 focus:outline-none focus:ring-2 focus:ring-kos-gold/20"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label
              htmlFor="waitlist-name"
              className="block text-sm font-medium text-gray-300 mb-2"
            >
              Name (optional)
            </label>
            <input
              id="waitlist-name"
              name="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="w-full rounded-lg bg-white/5 border border-white/12 px-4 py-3 text-white placeholder-gray-500 focus:border-kos-gold/50 focus:outline-none focus:ring-2 focus:ring-kos-gold/20"
              placeholder="Your name"
            />
          </div>

          <label className="flex items-start gap-3 text-sm text-white/80">
            <input
              type="checkbox"
              name="foundingMemberInterest"
              checked={foundingMemberInterest}
              onChange={(event) =>
                setFoundingMemberInterest(event.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-white/30 bg-white/5 text-kos-gold"
            />
            <span>{WAITLIST_FOUNDING_MEMBER_LABEL}</span>
          </label>

          <label className="flex items-start gap-3 text-sm text-white/80">
            <input
              id="waitlist-consent"
              type="checkbox"
              name="consent"
              required
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-1 h-4 w-4 rounded border-white/30 bg-white/5 text-kos-gold"
            />
            <span>{WAITLIST_CONSENT_LABEL}</span>
          </label>

          {state === "error" && message ? (
            <p
              role="alert"
              className="rounded-lg bg-red-500/20 border border-red-500/50 p-3 text-sm text-red-300"
            >
              {message}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={state === "submitting"}
            className="inline-flex items-center rounded-xl bg-[#F5B942] px-4 py-2 text-sm font-semibold text-black shadow-[0_0_25px_rgba(245,185,66,0.35)] hover:opacity-90 disabled:opacity-60"
          >
            {state === "submitting" ? "Submitting…" : "Join waitlist"}
          </button>
        </form>
      )}

      <aside className="mt-6 border-t border-white/10 pt-4 text-xs leading-5 text-white/55">
        <p className="font-semibold text-white/70">
          {WAITLIST_PRIVACY_NOTICE_HEADING}
        </p>
        <p className="mt-2">{WAITLIST_PRIVACY_NOTICE_SHORT}</p>
      </aside>
    </section>
  );
}
