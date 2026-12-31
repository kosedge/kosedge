"use client";

import { useState } from "react";
import { retentionFetch } from "./retention-api";
import type { RetentionWatchlistItem } from "@/lib/retention/types";
import type {
  SyntheticGame,
  SyntheticTeam,
} from "@/lib/retention/synthetic-fixtures";

type Catalog = {
  teams: SyntheticTeam[];
  games: SyntheticGame[];
};

export default function WatchlistPanel({
  initialItems,
  initialCatalog,
}: {
  initialItems: RetentionWatchlistItem[];
  initialCatalog: Catalog;
}) {
  const [items, setItems] = useState<RetentionWatchlistItem[]>(initialItems);
  const [catalog] = useState<Catalog>(initialCatalog);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function reload() {
    const list = await retentionFetch<{ items: RetentionWatchlistItem[] }>(
      "/api/pro/retention/watchlist",
    );
    if (!list.ok) {
      setError(list.error);
      return;
    }
    setError(null);
    setItems(list.data.items);
  }

  async function addTeam(team: SyntheticTeam) {
    setBusy(team.id);
    const res = await retentionFetch<{ item: RetentionWatchlistItem }>(
      "/api/pro/retention/watchlist",
      {
        method: "POST",
        body: JSON.stringify({
          kind: "TEAM",
          sportKey: team.sportKey,
          targetId: team.id,
          label: team.name,
        }),
      },
    );
    setBusy(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    await reload();
  }

  async function addGame(game: SyntheticGame) {
    setBusy(game.id);
    const res = await retentionFetch<{ item: RetentionWatchlistItem }>(
      "/api/pro/retention/watchlist",
      {
        method: "POST",
        body: JSON.stringify({
          kind: "GAME",
          sportKey: game.sportKey,
          targetId: game.id,
          label: game.label,
        }),
      },
    );
    setBusy(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    await reload();
  }

  async function remove(id: string) {
    setBusy(id);
    const res = await retentionFetch(`/api/pro/retention/watchlist/${id}`, {
      method: "DELETE",
    });
    setBusy(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    await reload();
  }

  const watched = new Set(items.map((i) => `${i.kind}:${i.targetId}`));

  return (
    <section className="rounded-2xl border border-kos-border bg-kos-surface/30 p-5">
      <h2 className="text-lg font-semibold">Watchlist</h2>
      <p className="mt-1 text-sm text-kos-text/65">
        CFB DEV catalog. Add or remove teams and games. NFL boards stay NO-GO.
      </p>
      {error ? (
        <p className="mt-3 text-sm text-red-400" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-kos-text/60">
            On your list
          </h3>
          {items.length === 0 ? (
            <p className="mt-3 text-sm text-kos-text/55">
              Empty — pick a team or game from the catalog.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-kos-border/80 bg-black/20 px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium">{item.label}</p>
                    <p className="text-xs text-kos-text/55">
                      {item.kind} · {item.sportKey}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="rounded-lg border border-kos-border px-2.5 py-1 text-xs hover:border-red-400/50"
                    disabled={busy === item.id}
                    onClick={() => void remove(item.id)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-kos-text/60">
            DEV catalog
          </h3>
          <p className="mt-2 text-xs font-medium text-kos-gold/90">Teams</p>
          <ul className="mt-2 space-y-2">
            {catalog.teams.map((team) => {
              const on = watched.has(`TEAM:${team.id}`);
              return (
                <li
                  key={team.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-kos-border/80 px-3 py-2"
                >
                  <span className="text-sm">
                    {team.name}{" "}
                    <span className="text-kos-text/50">({team.abbr})</span>
                  </span>
                  <button
                    type="button"
                    disabled={on || busy === team.id}
                    className="rounded-lg border border-kos-gold/40 bg-kos-gold/10 px-2.5 py-1 text-xs text-kos-gold disabled:opacity-40"
                    onClick={() => void addTeam(team)}
                  >
                    {on ? "Added" : "Add"}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-xs font-medium text-kos-gold/90">Games</p>
          <ul className="mt-2 space-y-2">
            {catalog.games.map((game) => {
              const on = watched.has(`GAME:${game.id}`);
              return (
                <li
                  key={game.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-kos-border/80 px-3 py-2"
                >
                  <span className="text-sm">{game.label}</span>
                  <button
                    type="button"
                    disabled={on || busy === game.id}
                    className="rounded-lg border border-kos-gold/40 bg-kos-gold/10 px-2.5 py-1 text-xs text-kos-gold disabled:opacity-40"
                    onClick={() => void addGame(game)}
                  >
                    {on ? "Added" : "Add"}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
