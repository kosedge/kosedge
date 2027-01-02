/** Explicit panel states for the staff ops dashboard. Never invent a pass. */
export const OPS_PANEL_STATES = [
  "ok",
  "degraded",
  "offline-expected",
  "unknown",
] as const;

export type OpsPanelState = (typeof OPS_PANEL_STATES)[number];

export type OpsPanelItem = {
  id: string;
  label: string;
  state: OpsPanelState;
  /** Human reason. Never include secret values. */
  detail: string;
  /** Extra facts (counts, timestamps, failure names). No secrets. */
  facts?: Record<string, string | number | boolean | null>;
};

export type OpsPanel = {
  id: string;
  title: string;
  state: OpsPanelState;
  summary: string;
  items: OpsPanelItem[];
};

export type OpsSnapshot = {
  generatedAt: string;
  /** True while C10 containment holds. Railway must not display as a pass. */
  c10Containment: boolean;
  panels: OpsPanel[];
};

export const OPS_SPORTS = [
  "nfl",
  "cfb",
  "mlb",
  "nba",
  "nhl",
  "wnba",
  "ncaam",
] as const;

export type OpsSport = (typeof OPS_SPORTS)[number];

export const RAILWAY_SERVICE_IDS = [
  "model-service",
  "worker",
  "beat",
  "postgres",
  "redis",
] as const;

export type RailwayServiceId = (typeof RAILWAY_SERVICE_IDS)[number];
