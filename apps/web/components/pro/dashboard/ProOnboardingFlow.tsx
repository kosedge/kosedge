"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FOOTBALL_PUBLIC_NUMBERS_HEADING,
  isFootballPublicFlagOff,
} from "@/lib/cfb-edge-board-public";
import { SPORTS, type SportKey } from "@/lib/sports";
import {
  ODDS_FORMATS,
  PREFERENCE_TIMEZONES,
  type OddsFormatPref,
  type PreferenceTimezone,
  type UserPreferenceRecord,
} from "@/lib/preferences/types";

type Props = {
  initial?: UserPreferenceRecord | null;
  /** Tests inject a saver; production uses /api/pro/preferences. */
  onSave?: (payload: {
    sports: SportKey[];
    oddsFormat: OddsFormatPref;
    timezone: PreferenceTimezone;
    onboardingCompleted: boolean;
  }) => Promise<void> | void;
};

const ODDS_LABELS: Record<OddsFormatPref, string> = {
  american: "American (−110)",
  decimal: "Decimal (1.91)",
  fractional: "Fractional (10/11)",
};

export default function ProOnboardingFlow({ initial, onSave }: Props) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [sports, setSports] = useState<SportKey[]>(initial?.sports ?? []);
  const [oddsFormat, setOddsFormat] = useState<OddsFormatPref>(
    initial?.oddsFormat ?? "american",
  );
  const [timezone, setTimezone] = useState<PreferenceTimezone>(
    initial?.timezone ?? "America/New_York",
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const steps = useMemo(
    () => ["Sports", "Odds format", "Timezone"] as const,
    [],
  );

  function toggleSport(key: SportKey) {
    setSports((prev) =>
      prev.includes(key) ? prev.filter((s) => s !== key) : [...prev, key],
    );
  }

  async function submit() {
    setError(null);
    if (sports.length === 0) {
      setError("Pick at least one sport.");
      setStep(0);
      return;
    }
    setSaving(true);
    const payload = {
      sports,
      oddsFormat,
      timezone,
      onboardingCompleted: true,
    };
    try {
      if (onSave) {
        await onSave(payload);
      } else {
        const res = await fetch("/api/pro/preferences", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(body?.error ?? "Could not save preferences.");
        }
      }
      router.push("/pro");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save preferences.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-kos-gold">
        First-run setup
      </p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
        Set up Pro
      </h1>
      <p className="mt-2 text-sm text-white/70">
        Step {step + 1} of {steps.length}: {steps[step]}
      </p>

      <ol className="mt-4 flex gap-2" aria-label="Onboarding steps">
        {steps.map((label, i) => (
          <li
            key={label}
            className={
              i === step
                ? "rounded-full bg-kos-gold px-3 py-1 text-xs font-semibold text-black"
                : "rounded-full border border-white/15 px-3 py-1 text-xs text-white/55"
            }
          >
            {label}
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <fieldset className="mt-8">
          <legend className="text-sm font-semibold">Sports you follow</legend>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {SPORTS.map((s) => {
              const checked = sports.includes(s.key);
              return (
                <label
                  key={s.key}
                  className={
                    checked
                      ? "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-kos-gold/45 bg-kos-gold/10 px-3 text-sm"
                      : "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 text-sm"
                  }
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSport(s.key)}
                    className="h-4 w-4"
                  />
                  {s.fullName}
                  {isFootballPublicFlagOff(s.key) ? (
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-white/45">
                      {FOOTBALL_PUBLIC_NUMBERS_HEADING}
                    </span>
                  ) : null}
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      {step === 1 ? (
        <fieldset className="mt-8">
          <legend className="text-sm font-semibold">Odds format</legend>
          <div className="mt-3 grid gap-2">
            {ODDS_FORMATS.map((fmt) => (
              <label
                key={fmt}
                className={
                  oddsFormat === fmt
                    ? "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-kos-gold/45 bg-kos-gold/10 px-3 text-sm"
                    : "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 text-sm"
                }
              >
                <input
                  type="radio"
                  name="oddsFormat"
                  value={fmt}
                  checked={oddsFormat === fmt}
                  onChange={() => setOddsFormat(fmt)}
                />
                {ODDS_LABELS[fmt]}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {step === 2 ? (
        <fieldset className="mt-8">
          <legend className="text-sm font-semibold">Timezone</legend>
          <label className="mt-3 block text-sm text-white/70" htmlFor="tz">
            Kickoff times display in this zone.
          </label>
          <select
            id="tz"
            className="mt-2 min-h-11 w-full rounded-xl border border-white/15 bg-kos-black px-3 text-sm"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value as PreferenceTimezone)}
          >
            {PREFERENCE_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </fieldset>
      ) : null}

      {error ? (
        <p className="mt-4 text-sm text-red-400" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-8 flex flex-wrap gap-3">
        {step > 0 ? (
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-xl border border-white/15 px-4 text-sm hover:bg-white/10"
            onClick={() => setStep((s) => s - 1)}
          >
            Back
          </button>
        ) : null}
        {step < steps.length - 1 ? (
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-xl bg-kos-gold px-4 text-sm font-semibold text-black hover:opacity-90"
            onClick={() => {
              if (step === 0 && sports.length === 0) {
                setError("Pick at least one sport.");
                return;
              }
              setError(null);
              setStep((s) => s + 1);
            }}
          >
            Continue
          </button>
        ) : (
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-xl bg-kos-gold px-4 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-60"
            onClick={() => void submit()}
            disabled={saving}
          >
            {saving ? "Saving…" : "Save preferences"}
          </button>
        )}
      </div>
    </div>
  );
}
