"use client";

import { useState } from "react";
import { retentionFetch } from "./retention-api";
import type { WeeklyReport } from "@/lib/retention/report";

export default function ReportPanel() {
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setBusy(true);
    const res = await retentionFetch<WeeklyReport>("/api/pro/retention/report");
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    setReport(res.data);
  }

  return (
    <section className="rounded-2xl border border-kos-border bg-kos-surface/30 p-5">
      <h2 className="text-lg font-semibold">Weekly report</h2>
      <p className="mt-1 text-sm text-kos-text/65">
        Rendered from your watchlist and DEV/synthetic CFB fixtures. Viewable
        here only — this document is never sent.
      </p>
      {error ? (
        <p className="mt-3 text-sm text-red-400" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={busy}
        className="mt-4 rounded-lg border border-kos-gold/40 bg-kos-gold/15 px-3 py-1.5 text-sm text-kos-gold"
        onClick={() => void load()}
      >
        {report ? "Refresh report" : "View weekly report"}
      </button>
      {report ? (
        <div className="mt-4">
          <p className="mb-2 text-xs text-kos-text/55">
            source={report.source} · sent={String(report.sent)} · delivery=
            {report.delivery} · items={report.watchlistCount}
          </p>
          <iframe
            title="Weekly retention report"
            sandbox=""
            className="h-[520px] w-full rounded-xl border border-kos-border bg-black"
            srcDoc={report.html}
          />
        </div>
      ) : null}
    </section>
  );
}
