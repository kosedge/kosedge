import {
  evaluateCfbSubscriberForecastRelease,
  evaluateNflSubscriberForecastRelease,
} from "@/lib/cfb-edge-board-public";
import { evaluateAlertRules, NEW_INSIGHT_LOOKBACK_MS } from "./alert-rules";
import { escapeHtml } from "./html";
import {
  SYNTHETIC_GAMES,
  SYNTHETIC_INSIGHTS,
  SYNTHETIC_NOW_ISO,
  SYNTHETIC_TEAMS,
  syntheticAlertEvents,
} from "./synthetic-fixtures";
import type {
  RetentionAlertRule,
  RetentionWatchlistItem,
  UserRetentionPrefs,
} from "./types";

export type WeeklyReportInput = {
  userId: string;
  watchlist: RetentionWatchlistItem[];
  rules: RetentionAlertRule[];
  prefs: UserRetentionPrefs;
  now?: string;
};

export type WeeklyReport = {
  html: string;
  generatedAt: string;
  source: "synthetic";
  sent: false;
  delivery: "never";
  watchlistCount: number;
  previewHitCount: number;
};

function teamName(id: string): string {
  return SYNTHETIC_TEAMS.find((t) => t.id === id)?.name ?? id;
}

function gameLabel(id: string): string {
  return SYNTHETIC_GAMES.find((g) => g.id === id)?.label ?? id;
}

function itemLabel(item: RetentionWatchlistItem): string {
  if (item.kind === "TEAM") return `${item.label} (${teamName(item.targetId)})`;
  return `${item.label} (${gameLabel(item.targetId)})`;
}

function footballForecastAllowed(sportKey: string): boolean {
  // Option B: retention has no served payload to hash. Stays closed
  // with observed_binding_unavailable even under a valid signed cert.
  if (sportKey === "nfl") return evaluateNflSubscriberForecastRelease().allowed;
  if (sportKey === "cfb" || sportKey === "ncaaf") {
    return evaluateCfbSubscriberForecastRelease().allowed;
  }
  return true;
}

/**
 * Renders a weekly HTML digest from the subscriber watchlist + DEV fixtures.
 * Never accepts a delivery channel; callers must not send this document.
 * Uncertified NFL/CFB forecast sections are omitted structurally — not
 * generated and then string-replaced.
 */
export function generateWeeklyReport(input: WeeklyReportInput): WeeklyReport {
  const generatedAt = input.now ?? SYNTHETIC_NOW_ISO;
  const hits = evaluateAlertRules({
    rules: input.rules,
    events: syntheticAlertEvents(),
    prefs: input.prefs,
    watchlist: input.watchlist,
    now: generatedAt,
    watchlistOnly: true,
  });

  const watchRows =
    input.watchlist.length === 0
      ? `<tr><td colspan="3">Nothing on the watchlist yet — add a CFB DEV team or game.</td></tr>`
      : input.watchlist
          .map(
            (item) =>
              `<tr><td>${escapeHtml(item.kind)}</td><td>${escapeHtml(item.sportKey)}</td><td>${escapeHtml(itemLabel(item))}</td></tr>`,
          )
          .join("");

  const nowMs = Date.parse(generatedAt);
  const insights = SYNTHETIC_INSIGHTS.filter((insight) => {
    if (!footballForecastAllowed(insight.sportKey)) return false;
    const published = Date.parse(insight.publishedAt);
    if (!Number.isFinite(published)) return false;
    if (nowMs - published > NEW_INSIGHT_LOOKBACK_MS) return false;
    return (
      input.watchlist.some(
        (item) =>
          item.kind === "TEAM" && insight.teamIds.includes(item.targetId),
      ) ||
      input.watchlist.some(
        (item) => item.kind === "GAME" && item.targetId === insight.gameId,
      )
    );
  });

  const hitSection =
    hits.length === 0
      ? ""
      : `  <h2>What would have fired</h2>
  <table>
    <thead><tr><th>Rule</th><th>Event</th><th>Why</th></tr></thead>
    <tbody>${hits
      .map(
        (hit) =>
          `<tr><td>${escapeHtml(hit.ruleKind)}</td><td>${escapeHtml(hit.label)}</td><td>${escapeHtml(hit.reason)}</td></tr>`,
      )
      .join("")}</tbody>
  </table>
`;

  const insightSection =
    insights.length === 0
      ? ""
      : `  <h2>Insights on your teams</h2>
  <ul>${insights
    .map(
      (insight) =>
        `<li><strong>${escapeHtml(insight.title)}</strong> — ${escapeHtml(insight.bottomLine)}</li>`,
    )
    .join("")}</ul>
`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <title>Kos Edge weekly retention report</title>
  <style>
    body { font-family: ui-sans-serif, system-ui, sans-serif; background: #070A0F; color: #E8ECF1; margin: 0; padding: 24px; }
    h1 { color: #F5B942; font-size: 22px; margin: 0 0 8px; }
    h2 { color: #7DCE82; font-size: 16px; margin: 24px 0 8px; }
    p, li, td, th { font-size: 14px; line-height: 1.45; }
    .banner { border: 1px solid #F5B94255; background: #F5B94214; padding: 12px 14px; border-radius: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #223042; }
    th { color: #9AA4B2; font-weight: 600; font-size: 12px; letter-spacing: 0.04em; text-transform: uppercase; }
    .muted { color: #9AA4B2; }
  </style>
</head>
<body>
  <p class="banner"><strong>In-app only.</strong> This weekly report is never emailed, pushed, or sent by SMS. Delivery channel: none.</p>
  <h1>Your week on Kos Edge</h1>
  <p class="muted">Generated ${escapeHtml(generatedAt)} · source: DEV/synthetic CFB fixtures · timezone ${escapeHtml(input.prefs.timezone)}</p>
  <h2>Watchlist</h2>
  <table>
    <thead><tr><th>Kind</th><th>Sport</th><th>Item</th></tr></thead>
    <tbody>${watchRows}</tbody>
  </table>
${hitSection}${insightSection}  <p class="muted">Digest schedule: ${escapeHtml(input.prefs.weeklyDigestDay)} ${String(input.prefs.weeklyDigestHour).padStart(2, "0")}:00 ${escapeHtml(input.prefs.timezone)}. Not sent.</p>
</body>
</html>`;

  return {
    html,
    generatedAt,
    source: "synthetic",
    sent: false,
    delivery: "never",
    watchlistCount: input.watchlist.length,
    previewHitCount: hits.length,
  };
}
