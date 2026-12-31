import {
  evaluateCfbSubscriberForecastRelease,
  evaluateNflSubscriberForecastRelease,
} from "@/lib/cfb-edge-board-public";
import type {
  AlertPreviewHit,
  GameStartEvent,
  LineMoveEvent,
  NewInsightEvent,
  RetentionAlertEvent,
  RetentionAlertRule,
  RetentionWatchlistItem,
  UserRetentionPrefs,
} from "./types";

export const DEFAULT_LINE_MOVE_THRESHOLD = 1;
export const DEFAULT_GAME_START_LEAD_MINUTES = 60;
export const NEW_INSIGHT_LOOKBACK_MS = 48 * 60 * 60 * 1000;

function kindEnabled(
  rule: RetentionAlertRule,
  prefs: UserRetentionPrefs,
): boolean {
  if (!rule.enabled) return false;
  if (rule.kind === "LINE_MOVE") return prefs.alertLineMoves;
  if (rule.kind === "GAME_START") return prefs.alertGameStarts;
  return prefs.alertNewInsights;
}

function eventTouchesWatchlist(
  event: RetentionAlertEvent,
  watchlist: RetentionWatchlistItem[],
): boolean {
  if (watchlist.length === 0) return false;
  return watchlist.some((item) => {
    if (item.sportKey !== event.sportKey) return false;
    if (item.kind === "TEAM") {
      return event.teamIds.includes(item.targetId);
    }
    if (event.type === "new_insight") {
      return event.gameId === item.targetId;
    }
    return event.gameId === item.targetId;
  });
}

function ruleScopeMatches(
  rule: RetentionAlertRule,
  event: RetentionAlertEvent,
): boolean {
  if (rule.sportKey && rule.sportKey !== event.sportKey) return false;
  if (!rule.targetId) return true;
  if (event.teamIds.includes(rule.targetId)) return true;
  if (event.type === "new_insight") {
    return event.gameId === rule.targetId || event.insightId === rule.targetId;
  }
  return event.gameId === rule.targetId;
}

function evaluateLineMove(
  rule: RetentionAlertRule,
  event: LineMoveEvent,
): string | null {
  const threshold = rule.threshold ?? DEFAULT_LINE_MOVE_THRESHOLD;
  const move = Math.abs(event.currentLine - event.openLine);
  if (move + 1e-9 < threshold) return null;
  return `${event.market} moved ${move.toFixed(1)} pts (threshold ${threshold})`;
}

function evaluateGameStart(
  rule: RetentionAlertRule,
  event: GameStartEvent,
  nowMs: number,
): string | null {
  const lead = rule.leadMinutes ?? DEFAULT_GAME_START_LEAD_MINUTES;
  const startMs = Date.parse(event.startTime);
  if (!Number.isFinite(startMs)) return null;
  const deltaMin = (startMs - nowMs) / 60000;
  if (deltaMin < 0) return null;
  if (deltaMin > lead) return null;
  return `kickoff in ${Math.round(deltaMin)} min (lead ${lead})`;
}

function evaluateNewInsight(
  event: NewInsightEvent,
  nowMs: number,
): string | null {
  const published = Date.parse(event.publishedAt);
  if (!Number.isFinite(published)) return null;
  if (nowMs - published > NEW_INSIGHT_LOOKBACK_MS) return null;
  if (published > nowMs + 60_000) return null;
  return `new Insight within 48h: ${event.title}`;
}

export type EvaluateAlertsInput = {
  rules: RetentionAlertRule[];
  events: RetentionAlertEvent[];
  prefs: UserRetentionPrefs;
  watchlist: RetentionWatchlistItem[];
  now?: Date | string;
  /** When true, events must touch the user's watchlist. Default true. */
  watchlistOnly?: boolean;
};

export function evaluateAlertRules(
  input: EvaluateAlertsInput,
): AlertPreviewHit[] {
  const nowMs = Date.parse(
    typeof input.now === "string"
      ? input.now
      : (input.now ?? new Date()).toISOString(),
  );
  const watchlistOnly = input.watchlistOnly !== false;
  const hits: AlertPreviewHit[] = [];

  for (const rule of input.rules) {
    if (!kindEnabled(rule, input.prefs)) continue;

    for (const event of input.events) {
      const expectedType =
        rule.kind === "LINE_MOVE"
          ? "line_move"
          : rule.kind === "GAME_START"
            ? "game_start"
            : "new_insight";
      if (event.type !== expectedType) continue;
      if (
        event.sportKey === "nfl" &&
        // Option B: closed until bound (observed_binding_unavailable).
        !evaluateNflSubscriberForecastRelease().allowed
      ) {
        continue;
      }
      if (
        event.sportKey === "cfb" &&
        !evaluateCfbSubscriberForecastRelease().allowed
      ) {
        continue;
      }
      if (!ruleScopeMatches(rule, event)) continue;
      if (watchlistOnly && !eventTouchesWatchlist(event, input.watchlist)) {
        continue;
      }

      let reason: string | null = null;
      if (event.type === "line_move") {
        reason = evaluateLineMove(rule, event);
      } else if (event.type === "game_start") {
        reason = evaluateGameStart(rule, event, nowMs);
      } else {
        reason = evaluateNewInsight(event, nowMs);
      }
      if (!reason) continue;

      const label = event.type === "new_insight" ? event.title : event.label;

      hits.push({
        ruleId: rule.id,
        ruleKind: rule.kind,
        eventId: event.id,
        eventType: event.type,
        reason,
        label,
        delivery: "noop",
      });
    }
  }

  return hits;
}
