/**
 * Line Curve sport allowlist. Football (and unknown/empty) fail closed.
 * "football" is ambiguous and is rejected — never mapped to CFB.
 * Only explicitly allowlisted non-football sports skip the football cert gate.
 */

export const LINE_CURVE_FOOTBALL_SPORTS = ["nfl", "cfb", "ncaaf"] as const;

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
  if (!sport || sport === "unknown" || sport === "football") {
    return { kind: "rejected", sport: sport || "empty" };
  }
  if (sport === "nfl") return { kind: "football", sport: "nfl" };
  if (sport === "cfb" || sport === "ncaaf") {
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

export function collectPostLineCurveSports(body: {
  sport?: unknown;
  snapshot?: { sport?: unknown };
  model?: { sport?: unknown };
}): unknown[] {
  return [body.sport, body.snapshot?.sport, body.model?.sport];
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

export function lineCurveSportsMismatch(sports: unknown[]): boolean {
  const normalized = sports
    .filter((value) => value != null && value !== "")
    .map((value) => normalizeSport(value));
  if (normalized.length <= 1) return false;
  return normalized.some((sport) => sport !== normalized[0]);
}

function legMissingSport(
  leg:
    | {
        snapshot?: { sport?: unknown };
        model?: { sport?: unknown };
      }
    | null
    | undefined,
): boolean {
  if (!leg) return false;
  const snap = leg.snapshot?.sport;
  const model = leg.model?.sport;
  return snap == null || snap === "" || model == null || model === "";
}

export function optimizeLegMissingSport(body: {
  legA?: { snapshot?: { sport?: unknown }; model?: { sport?: unknown } };
  legB?: { snapshot?: { sport?: unknown }; model?: { sport?: unknown } };
}): boolean {
  return legMissingSport(body.legA) || legMissingSport(body.legB);
}
