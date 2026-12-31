import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryRetentionStore } from "@/lib/retention/memory-store";
import {
  RetentionConflictError,
  RetentionNotFoundError,
} from "@/lib/retention/errors";

describe("InMemoryRetentionStore CRUD", () => {
  let store: InMemoryRetentionStore;

  beforeEach(() => {
    store = new InMemoryRetentionStore();
  });

  it("adds, lists, and removes team and game watchlist items", async () => {
    const team = await store.addWatchlist("u1", {
      kind: "TEAM",
      sportKey: "cfb",
      targetId: "team_osu",
      label: "Ohio State",
    });
    const game = await store.addWatchlist("u1", {
      kind: "GAME",
      sportKey: "cfb",
      targetId: "game_osu_mich",
      label: "Michigan at Ohio State",
    });
    const listed = await store.listWatchlist("u1");
    expect(listed.map((i) => i.id).sort()).toEqual([team.id, game.id].sort());
    expect(listed.every((i) => i.userId === "u1")).toBe(true);

    await store.removeWatchlist("u1", team.id);
    const after = await store.listWatchlist("u1");
    expect(after).toHaveLength(1);
    expect(after[0]?.id).toBe(game.id);
  });

  it("rejects duplicate watchlist targets and missing deletes", async () => {
    await store.addWatchlist("u1", {
      kind: "TEAM",
      sportKey: "cfb",
      targetId: "team_osu",
      label: "Ohio State",
    });
    await expect(
      store.addWatchlist("u1", {
        kind: "TEAM",
        sportKey: "cfb",
        targetId: "team_osu",
        label: "Buckeyes",
      }),
    ).rejects.toBeInstanceOf(RetentionConflictError);

    await expect(store.removeWatchlist("u1", "missing")).rejects.toBeInstanceOf(
      RetentionNotFoundError,
    );
  });

  it("isolates watchlists by user", async () => {
    await store.addWatchlist("a", {
      kind: "TEAM",
      sportKey: "cfb",
      targetId: "team_osu",
      label: "Ohio State",
    });
    expect(await store.listWatchlist("b")).toEqual([]);
  });

  it("creates, updates, and removes alert rules", async () => {
    const created = await store.addAlertRule("u1", {
      kind: "LINE_MOVE",
      threshold: 1.5,
      sportKey: "cfb",
    });
    expect(created.threshold).toBe(1.5);
    expect(created.enabled).toBe(true);

    const updated = await store.updateAlertRule("u1", created.id, {
      enabled: false,
      threshold: 2,
    });
    expect(updated.enabled).toBe(false);
    expect(updated.threshold).toBe(2);

    await store.removeAlertRule("u1", created.id);
    expect(await store.listAlertRules("u1")).toEqual([]);
  });

  it("upserts namespaced UserRetentionPrefs", async () => {
    const first = await store.getPrefs("u1");
    expect(first.defaultSportKey).toBe("cfb");
    expect(first.timezone).toBe("America/New_York");

    const saved = await store.upsertPrefs("u1", {
      timezone: "America/Chicago",
      weeklyDigestDay: "sunday",
      weeklyDigestHour: 7,
      alertLineMoves: false,
    });
    expect(saved.timezone).toBe("America/Chicago");
    expect(saved.weeklyDigestDay).toBe("sunday");
    expect(saved.alertLineMoves).toBe(false);
    expect((await store.getPrefs("u1")).id).toBe(saved.id);
  });
});
