import type { SportKey } from "@/lib/sports";

export const RETENTION_WATCHLIST_KINDS = ["TEAM", "GAME"] as const;
export type RetentionWatchlistKind = (typeof RETENTION_WATCHLIST_KINDS)[number];

export const RETENTION_ALERT_KINDS = [
  "LINE_MOVE",
  "GAME_START",
  "NEW_INSIGHT",
] as const;
export type RetentionAlertKind = (typeof RETENTION_ALERT_KINDS)[number];

export const RETENTION_DIGEST_DAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;
export type RetentionDigestDay = (typeof RETENTION_DIGEST_DAYS)[number];

export type RetentionWatchlistItem = {
  id: string;
  userId: string;
  kind: RetentionWatchlistKind;
  sportKey: SportKey;
  targetId: string;
  label: string;
  createdAt: string;
  updatedAt: string;
};

export type RetentionAlertRule = {
  id: string;
  userId: string;
  kind: RetentionAlertKind;
  enabled: boolean;
  sportKey: SportKey | null;
  targetId: string | null;
  /** Absolute points of line movement required (LINE_MOVE). */
  threshold: number | null;
  /** Minutes before startTime (GAME_START). */
  leadMinutes: number | null;
  createdAt: string;
  updatedAt: string;
};

export type UserRetentionPrefs = {
  id: string;
  userId: string;
  timezone: string;
  weeklyDigestDay: RetentionDigestDay;
  weeklyDigestHour: number;
  alertLineMoves: boolean;
  alertGameStarts: boolean;
  alertNewInsights: boolean;
  defaultSportKey: SportKey;
  createdAt: string;
  updatedAt: string;
};

export type CreateWatchlistInput = {
  kind: RetentionWatchlistKind;
  sportKey: SportKey;
  targetId: string;
  label: string;
};

export type CreateAlertRuleInput = {
  kind: RetentionAlertKind;
  enabled?: boolean;
  sportKey?: SportKey | null;
  targetId?: string | null;
  threshold?: number | null;
  leadMinutes?: number | null;
};

export type UpdateAlertRuleInput = {
  enabled?: boolean;
  sportKey?: SportKey | null;
  targetId?: string | null;
  threshold?: number | null;
  leadMinutes?: number | null;
};

export type UpsertRetentionPrefsInput = {
  timezone?: string;
  weeklyDigestDay?: RetentionDigestDay;
  weeklyDigestHour?: number;
  alertLineMoves?: boolean;
  alertGameStarts?: boolean;
  alertNewInsights?: boolean;
  defaultSportKey?: SportKey;
};

export type LineMoveEvent = {
  type: "line_move";
  id: string;
  sportKey: SportKey;
  gameId: string;
  teamIds: string[];
  market: "spread" | "total";
  openLine: number;
  currentLine: number;
  asOf: string;
  label: string;
};

export type GameStartEvent = {
  type: "game_start";
  id: string;
  sportKey: SportKey;
  gameId: string;
  teamIds: string[];
  startTime: string;
  label: string;
};

export type NewInsightEvent = {
  type: "new_insight";
  id: string;
  sportKey: SportKey;
  insightId: string;
  teamIds: string[];
  gameId?: string;
  title: string;
  publishedAt: string;
};

export type RetentionAlertEvent =
  | LineMoveEvent
  | GameStartEvent
  | NewInsightEvent;

export type AlertPreviewHit = {
  ruleId: string;
  ruleKind: RetentionAlertKind;
  eventId: string;
  eventType: RetentionAlertEvent["type"];
  reason: string;
  label: string;
  /** Always noop — preview never delivers. */
  delivery: "noop";
};

export type AlertDeliveryPayload = {
  id: string;
  userId: string;
  hit: AlertPreviewHit;
};

export type AlertDeliveryResult = {
  attempted: boolean;
  delivered: boolean;
  skipped: boolean;
  channel: "noop";
  reason: string;
  payloadId: string;
};
