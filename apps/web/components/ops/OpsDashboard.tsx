import type {
  OpsPanel,
  OpsPanelState,
  OpsSnapshot,
} from "@/lib/ops-dashboard/types";

const STATE_STYLES: Record<OpsPanelState, string> = {
  ok: "border-edge-green/40 bg-edge-green/10 text-edge-green",
  degraded: "border-amber-400/40 bg-amber-400/10 text-amber-100",
  "offline-expected": "border-sky-400/40 bg-sky-400/10 text-sky-100",
  unknown: "border-white/20 bg-white/5 text-white/70",
};

const STATE_LABEL: Record<OpsPanelState, string> = {
  ok: "OK",
  degraded: "DEGRADED",
  "offline-expected": "OFFLINE-EXPECTED",
  unknown: "UNKNOWN",
};

function StatePill({ state }: { state: OpsPanelState }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${STATE_STYLES[state]}`}
    >
      {STATE_LABEL[state]}
    </span>
  );
}

function PanelCard({ panel }: { panel: OpsPanel }) {
  return (
    <section className="rounded-2xl border border-kos-border bg-kos-surface/50 p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-kos-text">{panel.title}</h2>
        <StatePill state={panel.state} />
      </header>
      <p className="mt-2 text-sm text-white/65">{panel.summary}</p>
      <ul className="mt-4 divide-y divide-white/10">
        {panel.items.map((item) => (
          <li
            key={item.id}
            className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-kos-text">
                  {item.label}
                </span>
                <StatePill state={item.state} />
              </div>
              <p className="mt-1 text-sm text-white/65">{item.detail}</p>
              {item.facts?.failures && (
                <p className="mt-1 text-sm text-amber-200">
                  Failures still visible: {String(item.facts.failures)}
                </p>
              )}
            </div>
            {item.facts?.htmlUrl && (
              <a
                className="text-xs text-kos-gold underline-offset-2 hover:underline"
                href={String(item.facts.htmlUrl)}
                rel="noreferrer"
              >
                Open run
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OpsDashboard({ snapshot }: { snapshot: OpsSnapshot }) {
  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-kos-gold">
        Staff only
      </p>
      <h1 className="mt-2 text-3xl font-bold text-kos-text">Ops dashboard</h1>
      <p className="mt-2 text-sm text-white/65">
        System health at a glance. Generated {snapshot.generatedAt}. No secrets
        are displayed. Model-service is never called from the browser.
      </p>
      <p className="mt-3 text-sm">
        <a
          className="text-kos-gold underline-offset-2 hover:underline"
          href="/internal/ops/billing-reconciliation"
        >
          Billing reconciliation (offline, read-only)
        </a>
      </p>

      {snapshot.c10Containment && (
        <div className="mt-6 rounded-2xl border border-sky-400/30 bg-sky-400/10 p-4 text-sm text-sky-100">
          <p className="font-semibold">C10 containment is in force</p>
          <p className="mt-1 opacity-90">
            Railway model-service, worker, beat, Postgres, and Redis are{" "}
            <strong>OFFLINE-EXPECTED</strong>. That is containment, not a
            verified pass. Web ping is evaluated independently.
          </p>
        </div>
      )}

      <div className="mt-8 grid gap-5">
        {snapshot.panels.map((p) => (
          <PanelCard key={p.id} panel={p} />
        ))}
      </div>
    </div>
  );
}
