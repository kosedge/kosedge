import "server-only";
import {
  DEFAULT_NFL_SEASON,
  fetchNflPublicInjuryRows,
} from "@/lib/nfl-public-intel";
import { normalizeTeamCode } from "@/lib/nfl-team-intel";

type InjuryRow = Record<string, string>;

export type NflInjuryUpdate = {
  id: string;
  season: number;
  week: number;
  player: string;
  team: string;
  position: string;
  reportStatus: string;
  practiceStatus: string;
  injury: string;
  change: string;
  changed: boolean;
  reportedAt: string | null;
  reportedAtLabel: string;
  text: string;
};

export type NflInjuryUpdatesResult = {
  season: number;
  asOf: string | null;
  team: string | null;
  items: NflInjuryUpdate[];
  error?: string;
};

const SEVERITY = new Map([
  ["Questionable", 1],
  ["Doubtful", 2],
  ["Out", 3],
]);

function clean(value: string | undefined): string {
  const text = (value ?? "").trim();
  return text === "NA" ? "" : text;
}

function status(row: InjuryRow): string {
  const raw = clean(row.report_status);
  const known = ["Out", "Doubtful", "Questionable"].find(
    (s) => s.toLowerCase() === raw.toLowerCase(),
  );
  return known ?? raw;
}

function playerName(row: InjuryRow): string {
  return (
    clean(row.full_name) ||
    [clean(row.first_name), clean(row.last_name)].filter(Boolean).join(" ")
  );
}

/** nflverse stores date_modified in UTC; explicit offsets are respected. */
export function parseInjuryReportTime(raw?: string): string | null {
  const value = clean(raw);
  const m =
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?\s*(Z|UTC|[+-]\d{2}(?::?\d{2})?)?$/i.exec(
      value,
    );
  if (!m) return null;
  const [, y, mo, d, h, mi, s = "00", fraction = "", zone = "Z"] = m;
  const day = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  if (
    day.getUTCFullYear() !== Number(y) ||
    day.getUTCMonth() !== Number(mo) - 1 ||
    day.getUTCDate() !== Number(d) ||
    Number(h) > 23 ||
    Number(mi) > 59 ||
    Number(s) > 59
  )
    return null;
  let offset = zone.toUpperCase();
  if (offset === "UTC") offset = "Z";
  else if (/^[+-]\d{2}$/.test(offset)) offset += ":00";
  else if (/^[+-]\d{4}$/.test(offset))
    offset = offset.slice(0, 3) + ":" + offset.slice(3);
  const ms = fraction.padEnd(3, "0").slice(0, 3);
  const ts = Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}.${ms}${offset}`);
  return Number.isFinite(ts) ? new Date(ts).toISOString() : null;
}

export function formatInjuryTime(value: string | null | undefined): string {
  if (!value) return "time unavailable";
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return "time unavailable";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
    timeZoneName: "short",
  }).format(new Date(ts));
}

function describeChange(
  current: string,
  previous: InjuryRow | undefined,
  week: number,
): { change: string; changed: boolean } {
  if (!previous) {
    return {
      change: current
        ? `newly listed as ${current}`
        : "newly added to the injury report with no game designation",
      changed: true,
    };
  }
  const before = status(previous);
  let change: string;
  if (current === before) {
    change = current
      ? `still listed as ${current}`
      : "no game designation listed";
  } else if (!before) {
    change = `newly listed as ${current}`;
  } else if (!current) {
    change = `no game designation listed (previous report: ${before})`;
  } else {
    const a = SEVERITY.get(before);
    const b = SEVERITY.get(current);
    const verb =
      a !== undefined && b !== undefined
        ? b > a
          ? "downgraded"
          : "upgraded"
        : "changed";
    change = `${verb} from ${before} to ${current}`;
  }
  const previousWeek = Number(previous.week);
  if (previousWeek < week - 1) {
    change += ` (compared with the Week ${previousWeek} report)`;
  }
  return { change, changed: current !== before };
}

/** Generate wording only from nflverse fields. Team filters never affect fetching. */
export function generateNflInjuryUpdates(
  rows: InjuryRow[],
  season: number,
  options?: { team?: string; limit?: number },
): NflInjuryUpdate[] {
  const reports = rows
    .map((row, index) => ({
      row,
      index,
      week: Number(clean(row.week)),
      time: parseInjuryReportTime(row.date_modified),
    }))
    .filter(
      ({ row, week }) =>
        clean(row.season) === String(season) &&
        /^\d+$/.test(clean(row.week)) &&
        week > 0 &&
        Boolean(playerName(row)) &&
        Boolean(clean(row.team)) &&
        Boolean(clean(row.report_status) || clean(row.practice_status)),
    );

  let latest = 0;
  for (const r of reports) latest = Math.max(latest, r.week);
  reports.sort((a, b) => {
    if (a.week !== b.week) return a.week - b.week;
    const at = a.time ? Date.parse(a.time) : 0;
    const bt = b.time ? Date.parse(b.time) : 0;
    return at - bt || a.index - b.index;
  });

  const team = options?.team ? normalizeTeamCode(options.team) : null;
  const previousByPlayer = new Map<string, InjuryRow>();
  const updates: NflInjuryUpdate[] = [];

  for (const { row, index, week, time } of reports) {
    const player = playerName(row);
    const rowTeam = normalizeTeamCode(clean(row.team)) ?? "";
    const id = clean(row.gsis_id);
    const key = id ? `id:${id}` : `name:${rowTeam}:${player.toLowerCase()}`;
    const previous = previousByPlayer.get(key);
    previousByPlayer.set(key, row);

    if (week < latest - 1 || (team && rowTeam !== team)) continue;

    const position = clean(row.position);
    const reportStatus = status(row);
    const practiceStatus = clean(row.practice_status);
    let injuries = [
      clean(row.report_primary_injury),
      clean(row.report_secondary_injury),
    ].filter(Boolean);
    if (injuries.length === 0) {
      injuries = [
        clean(row.practice_primary_injury),
        clean(row.practice_secondary_injury),
      ].filter(Boolean);
    }
    const injury = [...new Set(injuries)].join(" / ");
    const { change, changed } = describeChange(reportStatus, previous, week);

    let practice = `Practice: ${practiceStatus || "not listed"}`;
    const previousPractice = previous ? clean(previous.practice_status) : "";
    const practiceChanged = Boolean(
      previousPractice && practiceStatus && previousPractice !== practiceStatus,
    );
    if (practiceChanged) {
      practice += ` (previous report: ${previousPractice})`;
    }
    const injuryLabel = injury.toLowerCase().startsWith("not injury related")
      ? "Reason"
      : "Injury";
    const identity = [rowTeam, position].filter(Boolean).join(", ");
    updates.push({
      id: `${season}-${week}-${key}-${index}`,
      season,
      week,
      player,
      team: rowTeam,
      position,
      reportStatus,
      practiceStatus,
      injury,
      change,
      changed: changed || practiceChanged,
      reportedAt: time,
      reportedAtLabel: formatInjuryTime(time),
      text: `${player} (${identity}): ${change}. ${injuryLabel}: ${injury || "not listed"}. ${practice}.`,
    });
  }

  updates.sort((a, b) => {
    if (Boolean(a.reportedAt) !== Boolean(b.reportedAt)) {
      return a.reportedAt ? -1 : 1;
    }
    if (a.reportedAt && b.reportedAt && a.reportedAt !== b.reportedAt) {
      return Date.parse(b.reportedAt) - Date.parse(a.reportedAt);
    }
    if (a.week !== b.week) return b.week - a.week;
    if (a.changed !== b.changed) return a.changed ? -1 : 1;
    if (Boolean(a.reportStatus) !== Boolean(b.reportStatus))
      return a.reportStatus ? -1 : 1;
    return (
      a.team.localeCompare(b.team) ||
      a.player.localeCompare(b.player) ||
      a.id.localeCompare(b.id)
    );
  });

  const limit = options?.limit ?? 10;
  return updates.slice(0, Math.max(0, Math.trunc(limit)));
}

export async function fetchNflInjuryUpdates(options?: {
  team?: string;
  limit?: number;
}): Promise<NflInjuryUpdatesResult> {
  const team = options?.team ? normalizeTeamCode(options.team) : null;
  const season = DEFAULT_NFL_SEASON;
  try {
    const data = await fetchNflPublicInjuryRows();
    if (!data.fetched) throw new Error("Injury data unavailable");
    const rows = data.fetched.rows;
    if (
      !rows.some(
        (r) =>
          clean(r.season) === String(season) &&
          "report_status" in r &&
          "practice_status" in r,
      )
    )
      throw new Error("Invalid injury data");
    return {
      season,
      asOf: data.fetched.asOf,
      team,
      items: generateNflInjuryUpdates(rows, season, options),
    };
  } catch {
    return {
      season,
      asOf: null,
      team,
      items: [],
      error: "NFL injury updates are temporarily unavailable.",
    };
  }
}
