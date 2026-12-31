"use client";

import { useState } from "react";
import { retentionFetch } from "./retention-api";
import { RETENTION_DIGEST_DAYS } from "@/lib/retention/types";
import type { UserRetentionPrefs } from "@/lib/retention/types";

export default function PreferencesPanel({
  initialPrefs,
}: {
  initialPrefs: UserRetentionPrefs;
}) {
  const [prefs, setPrefs] = useState<UserRetentionPrefs>(initialPrefs);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!prefs) return;
    setBusy(true);
    setSaved(false);
    const res = await retentionFetch<{ prefs: UserRetentionPrefs }>(
      "/api/pro/retention/preferences",
      {
        method: "PUT",
        body: JSON.stringify({
          timezone: prefs.timezone,
          weeklyDigestDay: prefs.weeklyDigestDay,
          weeklyDigestHour: prefs.weeklyDigestHour,
          alertLineMoves: prefs.alertLineMoves,
          alertGameStarts: prefs.alertGameStarts,
          alertNewInsights: prefs.alertNewInsights,
          defaultSportKey: prefs.defaultSportKey,
        }),
      },
    );
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    setPrefs(res.data.prefs);
    setSaved(true);
  }

  return (
    <section className="rounded-2xl border border-kos-border bg-kos-surface/30 p-5">
      <h2 className="text-lg font-semibold">Saved preferences</h2>
      <p className="mt-1 text-sm text-kos-text/65">
        Namespaced as <code className="text-kos-gold">UserRetentionPrefs</code>{" "}
        so onboarding can keep its own fields.
      </p>
      {error ? (
        <p className="mt-3 text-sm text-red-400" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-sm">
          Timezone
          <input
            className="mt-1 block w-full rounded-lg border border-kos-border bg-black/40 px-2 py-1.5"
            value={prefs.timezone}
            onChange={(e) => setPrefs({ ...prefs, timezone: e.target.value })}
          />
        </label>
        <label className="text-sm">
          Weekly report day
          <select
            className="mt-1 block w-full rounded-lg border border-kos-border bg-black/40 px-2 py-1.5"
            value={prefs.weeklyDigestDay}
            onChange={(e) =>
              setPrefs({
                ...prefs,
                weeklyDigestDay: e.target
                  .value as UserRetentionPrefs["weeklyDigestDay"],
              })
            }
          >
            {RETENTION_DIGEST_DAYS.map((day) => (
              <option key={day} value={day}>
                {day}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Report hour (0–23)
          <input
            className="mt-1 block w-full rounded-lg border border-kos-border bg-black/40 px-2 py-1.5"
            type="number"
            min={0}
            max={23}
            value={prefs.weeklyDigestHour}
            onChange={(e) =>
              setPrefs({
                ...prefs,
                weeklyDigestHour: Number(e.target.value),
              })
            }
          />
        </label>
        <fieldset className="text-sm">
          <legend className="mb-1">Alert kinds</legend>
          {(
            [
              ["alertLineMoves", "Line moves"],
              ["alertGameStarts", "Game starts"],
              ["alertNewInsights", "New Insights"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="mr-4 inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={prefs[key]}
                onChange={(e) =>
                  setPrefs({ ...prefs, [key]: e.target.checked })
                }
              />
              {label}
            </label>
          ))}
        </fieldset>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          disabled={busy}
          className="rounded-lg border border-kos-gold/40 bg-kos-gold/15 px-3 py-1.5 text-sm text-kos-gold"
          onClick={() => void save()}
        >
          Save preferences
        </button>
        {saved ? <span className="text-sm text-kos-green">Saved.</span> : null}
      </div>
    </section>
  );
}
