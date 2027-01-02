"use client";

import { useState } from "react";
import { retentionFetch } from "./retention-api";
import type {
  AlertPreviewHit,
  RetentionAlertKind,
  RetentionAlertRule,
} from "@/lib/retention/types";

const KINDS: { kind: RetentionAlertKind; label: string }[] = [
  { kind: "LINE_MOVE", label: "Line move" },
  { kind: "GAME_START", label: "Game start" },
  { kind: "NEW_INSIGHT", label: "New Insight" },
];

export default function AlertsPanel({
  initialRules,
}: {
  initialRules: RetentionAlertRule[];
}) {
  const [rules, setRules] = useState<RetentionAlertRule[]>(initialRules);
  const [hits, setHits] = useState<AlertPreviewHit[] | null>(null);
  const [kind, setKind] = useState<RetentionAlertKind>("LINE_MOVE");
  const [threshold, setThreshold] = useState("1.5");
  const [lead, setLead] = useState("60");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function reload() {
    const res = await retentionFetch<{ rules: RetentionAlertRule[] }>(
      "/api/pro/retention/alerts",
    );
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    setRules(res.data.rules);
  }

  async function addRule() {
    setBusy(true);
    const body: Record<string, unknown> = { kind, sportKey: "cfb" };
    if (kind === "LINE_MOVE") body.threshold = Number(threshold);
    if (kind === "GAME_START") body.leadMinutes = Number(lead);
    const res = await retentionFetch<{ rule: RetentionAlertRule }>(
      "/api/pro/retention/alerts",
      { method: "POST", body: JSON.stringify(body) },
    );
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setHits(null);
    await reload();
  }

  async function toggle(rule: RetentionAlertRule) {
    const res = await retentionFetch(`/api/pro/retention/alerts/${rule.id}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled: !rule.enabled }),
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setHits(null);
    await reload();
  }

  async function remove(id: string) {
    const res = await retentionFetch(`/api/pro/retention/alerts/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setHits(null);
    await reload();
  }

  async function preview() {
    setBusy(true);
    const res = await retentionFetch<{ hits: AlertPreviewHit[] }>(
      "/api/pro/retention/alerts/preview",
      { method: "POST" },
    );
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    setHits(res.data.hits);
  }

  return (
    <section className="rounded-2xl border border-kos-border bg-kos-surface/30 p-5">
      <h2 className="text-lg font-semibold">Alert rules</h2>
      <p className="mt-1 text-sm text-kos-text/65">
        Line-move threshold, game start, and new Insight. Preview uses synthetic
        CFB fixtures. Alerts are not sent yet — preview does not send.
      </p>
      {error ? (
        <p className="mt-3 text-sm text-red-400" role="alert">
          {error}
        </p>
      ) : null}

      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void addRule();
        }}
      >
        <label className="text-sm">
          Kind
          <select
            className="mt-1 block rounded-lg border border-kos-border bg-black/40 px-2 py-1.5"
            value={kind}
            onChange={(e) => setKind(e.target.value as RetentionAlertKind)}
          >
            {KINDS.map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        {kind === "LINE_MOVE" ? (
          <label className="text-sm">
            Threshold (pts)
            <input
              className="mt-1 block w-24 rounded-lg border border-kos-border bg-black/40 px-2 py-1.5"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              inputMode="decimal"
            />
          </label>
        ) : null}
        {kind === "GAME_START" ? (
          <label className="text-sm">
            Lead (min)
            <input
              className="mt-1 block w-24 rounded-lg border border-kos-border bg-black/40 px-2 py-1.5"
              value={lead}
              onChange={(e) => setLead(e.target.value)}
              inputMode="numeric"
            />
          </label>
        ) : null}
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg border border-kos-gold/40 bg-kos-gold/15 px-3 py-1.5 text-sm text-kos-gold"
        >
          Add rule
        </button>
        <button
          type="button"
          disabled={busy}
          className="rounded-lg border border-kos-green/40 bg-kos-green/10 px-3 py-1.5 text-sm text-kos-green"
          onClick={() => void preview()}
        >
          Preview what would fire
        </button>
      </form>

      <ul className="mt-4 space-y-2">
        {rules.length === 0 ? (
          <li className="text-sm text-kos-text/55">No rules yet.</li>
        ) : (
          rules.map((rule) => (
            <li
              key={rule.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-kos-border/80 px-3 py-2"
            >
              <div>
                <p className="text-sm font-medium">
                  {rule.kind.replace(/_/g, " ")}
                  {!rule.enabled ? (
                    <span className="ml-2 text-xs text-kos-text/50">off</span>
                  ) : null}
                </p>
                <p className="text-xs text-kos-text/55">
                  {rule.kind === "LINE_MOVE"
                    ? `threshold ${rule.threshold} pts`
                    : rule.kind === "GAME_START"
                      ? `lead ${rule.leadMinutes} min`
                      : "new Insight lookback 48h"}
                  {rule.sportKey ? ` · ${rule.sportKey}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded-lg border border-kos-border px-2.5 py-1 text-xs"
                  onClick={() => void toggle(rule)}
                >
                  {rule.enabled ? "Disable" : "Enable"}
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-kos-border px-2.5 py-1 text-xs hover:border-red-400/50"
                  onClick={() => void remove(rule.id)}
                >
                  Remove
                </button>
              </div>
            </li>
          ))
        )}
      </ul>

      {hits ? (
        <div className="mt-5 rounded-xl border border-kos-green/30 bg-kos-green/5 p-4">
          <p className="text-sm font-semibold text-kos-green">
            Preview ({hits.length}) · delivery noop · not sent
          </p>
          {hits.length === 0 ? (
            <p className="mt-2 text-sm text-kos-text/60">
              Nothing would fire on the synthetic slate. Add a watchlist item
              and an enabled rule.
            </p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {hits.map((hit) => (
                <li key={`${hit.ruleId}-${hit.eventId}`}>
                  <span className="text-kos-gold">{hit.ruleKind}</span> —{" "}
                  {hit.label}: {hit.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
