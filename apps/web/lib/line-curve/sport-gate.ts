/**
 * Line Curve sport allowlist. Football (and unknown/empty) fail closed.
 * Only explicitly allowlisted non-football sports skip the football cert gate.
 */

export const LINE_CURVE_FOOTBALL_SPORTS = [
  "nfl",
  "cfb",
  "ncaaf",
  "football",
] as const;

export const LINE_CURVE_NON_FOOTBALL_SPORT_ALLOWLIST = [
  "nba",
  "mlb",
  "nhl",
  "wnba",
  "ncaam",
] as const;

export type LineCurveSportClass =
  | { kind: "football"; sport: "nfl" | "cfb" }
  | { kind: "allowlisted"; sport: string }
  | { kind: "rejected"; sport: string };

function normalizeSport(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase();
}

export function classifyLineCurveSport(raw: unknown): LineCurveSportClass {
  const sport = normalizeSport(raw);
  if (!sport || sport === "unknown") {
    return { kind: "rejected", sport: sport || "empty" };
  }
  if (sport === "nfl") return { kind: "football", sport: "nfl" };
  if (sport === "cfb" || sport === "ncaaf" || sport === "football") {
    return { kind: "football", sport: "cfb" };
  }
  if (
    (LINE_CURVE_NON_FOOTBALL_SPORT_ALLOWLIST as readonly string[]).includes(
      sport,
    )
  ) {
    return { kind: "allowlisted", sport };
  }
  return { kind: "rejected", sport };
}

export function collectOptimizeLineCurveSports(body: {
  sport?: unknown;
  legA?: { snapshot?: { sport?: unknown }; model?: { sport?: unknown } };
  legB?: { snapshot?: { sport?: unknown }; model?: { sport?: unknown } };
}): unknown[] {
  return [
    body.sport,
    body.legA?.snapshot?.sport,
    body.legA?.model?.sport,
    body.legB?.snapshot?.sport,
    body.legB?.model?.sport,
  ];
}
