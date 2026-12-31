import { describe, expect, it } from "vitest";
import { evaluateAlertRules } from "@/lib/retention/alert-rules";
import { defaultPrefsFor } from "@/lib/retention/prefs";
import {
  SYNTHETIC_NOW_ISO,
  syntheticAlertEvents,
} from "@/lib/retention/synthetic-fixtures";
import type {
  RetentionAlertRule,
  RetentionWatchlistItem,
} from "@/lib/retention/types";

const prefs = defaultPrefsFor("u1", new Date(SYNTHETIC_NOW_ISO));

function rule(
  partial: Partial<RetentionAlertRule> & Pick<RetentionAlertRule, "kind">,
): RetentionAlertRule {
  return {
    id: partial.id ?? `ar_${partial.kind}`,
    userId: "u1",
    enabled: true,
    sportKey: "cfb",
    targetId: null,
    threshold: partial.kind === "LINE_MOVE" ? 1.5 : null,
    leadMinutes: partial.kind === "GAME_START" ? 60 : null,
    createdAt: SYNTHETIC_NOW_ISO,
    updatedAt: SYNTHETIC_NOW_ISO,
    ...partial,
  };
}

const watchlist: RetentionWatchlistItem[] = [
  {
    id: "wl1",
    userId: "u1",
    kind: "TEAM",
    sportKey: "cfb",
    targetId: "team_osu",
    label: "Ohio State",
    createdAt: SYNTHETIC_NOW_ISO,
    updatedAt: SYNTHETIC_NOW_ISO,
  },
  {
    id: "wl2",
    userId: "u1",
    kind: "GAME",
    sportKey: "cfb",
    targetId: "game_osu_mich",
    label: "Michigan at Ohio State",
    createdAt: SYNTHETIC_NOW_ISO,
    updatedAt: SYNTHETIC_NOW_ISO,
  },
];

describe("evaluateAlertRules", () => {
  it("skips uncertified CFB and NFL events", () => {
    const hits = evaluateAlertRules({
      rules: [
        rule({ kind: "LINE_MOVE", threshold: 1.5 }),
        rule({ kind: "GAME_START", leadMinutes: 60, id: "ar_GAME_START" }),
        rule({ kind: "NEW_INSIGHT", id: "ar_NEW_INSIGHT" }),
      ],
      events: syntheticAlertEvents(),
      prefs,
      watchlist,
      now: SYNTHETIC_NOW_ISO,
    });
    expect(hits).toEqual([]);
  });

  it("does not fire CFB line-move while cert is unbound", () => {
    const hits = evaluateAlertRules({
      rules: [rule({ kind: "LINE_MOVE", threshold: 1.5 })],
      events: syntheticAlertEvents(),
      prefs,
      watchlist,
      now: SYNTHETIC_NOW_ISO,
    });
    expect(hits).toEqual([]);
  });

  it("does not fire line-move below threshold", () => {
    const hits = evaluateAlertRules({
      rules: [rule({ kind: "LINE_MOVE", threshold: 3 })],
      events: syntheticAlertEvents(),
      prefs,
      watchlist,
      now: SYNTHETIC_NOW_ISO,
    });
    expect(hits).toEqual([]);
  });

  it("does not fire CFB game-start or insights while cert is unbound", () => {
    const startHits = evaluateAlertRules({
      rules: [rule({ kind: "GAME_START", leadMinutes: 60 })],
      events: syntheticAlertEvents(),
      prefs,
      watchlist,
      now: SYNTHETIC_NOW_ISO,
    });
    expect(startHits).toEqual([]);
    const insightHits = evaluateAlertRules({
      rules: [rule({ kind: "NEW_INSIGHT" })],
      events: syntheticAlertEvents(),
      prefs,
      watchlist,
      now: SYNTHETIC_NOW_ISO,
    });
    expect(insightHits).toEqual([]);
  });

  it("respects disabled rules and preference kind switches", () => {
    const disabled = evaluateAlertRules({
      rules: [rule({ kind: "LINE_MOVE", enabled: false })],
      events: syntheticAlertEvents(),
      prefs,
      watchlist,
      now: SYNTHETIC_NOW_ISO,
    });
    expect(disabled).toEqual([]);

    const prefOff = evaluateAlertRules({
      rules: [rule({ kind: "LINE_MOVE" })],
      events: syntheticAlertEvents(),
      prefs: { ...prefs, alertLineMoves: false },
      watchlist,
      now: SYNTHETIC_NOW_ISO,
    });
    expect(prefOff).toEqual([]);
  });

  it("does not fire when the event is off the watchlist", () => {
    const oreOnly: RetentionWatchlistItem[] = [
      {
        id: "wl_ore",
        userId: "u1",
        kind: "TEAM",
        sportKey: "cfb",
        targetId: "team_ore",
        label: "Oregon",
        createdAt: SYNTHETIC_NOW_ISO,
        updatedAt: SYNTHETIC_NOW_ISO,
      },
    ];
    const hits = evaluateAlertRules({
      rules: [rule({ kind: "LINE_MOVE", threshold: 1.5 })],
      events: syntheticAlertEvents(),
      prefs,
      watchlist: oreOnly,
      now: SYNTHETIC_NOW_ISO,
    });
    expect(hits).toEqual([]);
  });
});
