import "server-only";
import { normalizeTeamCode } from "@/lib/nfl-team-intel";
import {
  MAX_CSV_BYTES,
  readResponseTextLimited,
} from "@/lib/public-feed-safety";

export type NflPublicIntelRow = Record<string, unknown>;

export type NflPublicIntelResult = {
  injury_as_of?: string | null;
  injuries_error?: string;
  season: number | null;
  week: number | null;
  team: string | null;
  count: number;
  rows: NflPublicIntelRow[];
  as_of: string | null;
  source_label: string;
  selection?: {
    requested?: {
      season?: number | null;
      week?: number | null;
      team?: string | null;
    };
    resolved?: {
      season?: number | null;
      week?: number | null;
      team?: string | null;
    };
    used_default?: {
      season?: boolean;
      week?: boolean;
      any?: boolean;
    };
    latest_available?: {
      season?: number | null;
      week?: number | null;
      row_count?: number;
      team_count?: number;
    };
    fallback_applied?: boolean;
  };
  error?: string;
};

export const DEFAULT_NFL_SEASON = 2026;
const NFLVERSE_ROSTER_URL = (season: number) =>
  `https://github.com/nflverse/nflverse-data/releases/download/rosters/roster_${season}.csv`;
const NFLVERSE_INJURIES_URL = (season: number) =>
  `https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_${season}.csv`;

const ACTIVE_ROSTER_STATUSES = new Set(["ACT"]);

const CACHE_TTL_MS = 30 * 60 * 1000;

type CachedCsv = {
  rows: Array<Record<string, string>>;
  asOf: string | null;
  expiresAt: number;
};

const csvCache = new Map<string, CachedCsv>();

export function clearNflPublicIntelCache(): void {
  csvCache.clear();
}

/**
 * Minimal RFC-4180 CSV parser (handles quoted fields, escaped quotes, CRLF/LF).
 */
export function parseCsvRecords(
  csvText: string,
): Array<Record<string, string>> {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else if (ch === "\r") {
      // ignore CR in CRLF
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== "") rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const out: Array<Record<string, string>> = [];
  for (let r = 1; r < rows.length; r += 1) {
    const cells = rows[r];
    if (cells.length === 0) continue;
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c];
      if (!key) continue;
      record[key] = (cells[c] ?? "").trim();
    }
    out.push(record);
  }
  return out;
}

function parseHeaderDateIso(raw: string | null): string | null {
  if (!raw) return null;
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? new Date(ts).toISOString() : null;
}

async function fetchCsvCached(
  url: string,
  timeoutMs = 10_000,
): Promise<{
  rows: Array<Record<string, string>>;
  asOf: string | null;
} | null> {
  const now = Date.now();
  const cached = csvCache.get(url);
  if (cached && cached.expiresAt > now) {
    return { rows: cached.rows, asOf: cached.asOf };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
      headers: {
        accept: "text/csv,text/plain;q=0.9,*/*;q=0.8",
        "user-agent": "KosEdge/1.0 (+https://kosedge.com)",
      },
    });
    if (!response.ok) return null;
    const text = await readResponseTextLimited(
      response,
      controller,
      MAX_CSV_BYTES,
    );
    const rows = parseCsvRecords(text);
    if (rows.length === 0) return null;
    const asOf = parseHeaderDateIso(response.headers.get("last-modified"));
    csvCache.set(url, { rows, asOf, expiresAt: now + CACHE_TTL_MS });
    return { rows, asOf };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Raw current-season injury history, sharing the bounded nflverse CSV cache. */
export async function fetchNflPublicInjuryRows() {
  const fetched = await fetchCsvCached(
    NFLVERSE_INJURIES_URL(DEFAULT_NFL_SEASON),
  );
  return { season: DEFAULT_NFL_SEASON, fetched };
}

export function isSupportedNflPublicSeason(season: number): boolean {
  return (
    Number.isInteger(season) && season >= 2020 && season <= DEFAULT_NFL_SEASON
  );
}

function unsupportedSeason(
  filters: { season?: number; team?: string },
  kind: "rosters" | "injuries",
): NflPublicIntelResult | null {
  if (filters.season == null || isSupportedNflPublicSeason(filters.season)) {
    return null;
  }
  return {
    season: null,
    week: null,
    team: filters.team ? cleanTeam(filters.team) : null,
    count: 0,
    rows: [],
    as_of: null,
    source_label: "nflverse public " + kind,
    error:
      kind === "rosters"
        ? "Live NFL roster data is temporarily unavailable."
        : "Live NFL injury data is temporarily unavailable.",
  };
}

function resolveSeason(requested?: number): number {
  return requested ?? DEFAULT_NFL_SEASON;
}

function cleanTeam(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim().toUpperCase();
  return normalizeTeamCode(trimmed) ?? trimmed;
}

function parseIntOrNull(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
}

function injurySummary(row: Record<string, string>): string | null {
  const parts = [
    row.report_primary_injury,
    row.report_secondary_injury,
    row.practice_primary_injury,
  ]
    .map((v) => (v ?? "").trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  return [...new Set(parts)].join(" / ");
}

export async function fetchNflPublicInjuries(filters?: {
  season?: number;
  week?: number;
  team?: string;
}): Promise<NflPublicIntelResult> {
  const unsupported = unsupportedSeason(filters ?? {}, "injuries");
  if (unsupported) return unsupported;
  const season = resolveSeason(filters?.season);
  const teamFilter = filters?.team ? cleanTeam(filters.team) : null;
  const fetched = await fetchCsvCached(NFLVERSE_INJURIES_URL(season));

  if (!fetched) {
    return {
      season: null,
      week: null,
      team: teamFilter,
      count: 0,
      rows: [],
      as_of: null,
      source_label: "nflverse public injuries",
      error: "Live NFL injury data is temporarily unavailable.",
    };
  }

  let maxWeek = 0;
  for (const r of fetched.rows) {
    const w = parseIntOrNull(r.week);
    if (w !== null && w > maxWeek) maxWeek = w;
  }
  const resolvedWeek =
    typeof filters?.week === "number" && Number.isFinite(filters.week)
      ? Math.trunc(filters.week)
      : maxWeek > 0
        ? maxWeek
        : null;

  const teamsSeen = new Set<string>();
  const matched: NflPublicIntelRow[] = [];

  for (const r of fetched.rows) {
    const rowWeek = parseIntOrNull(r.week);
    if (resolvedWeek !== null && rowWeek !== resolvedWeek) continue;
    const team = cleanTeam(r.team);
    if (!team) continue;
    teamsSeen.add(team);
    if (teamFilter && team !== teamFilter) continue;

    matched.push({
      season,
      week: rowWeek,
      team,
      position: r.position || null,
      player_name:
        r.full_name ||
        `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim() ||
        null,
      player_id: r.gsis_id || null,
      report_status: r.report_status || null,
      practice_status: r.practice_status || null,
      injury: injurySummary(r),
    });
  }

  matched.sort((a, b) => {
    const t = String(a.team ?? "").localeCompare(String(b.team ?? ""));
    if (t !== 0) return t;
    return String(a.player_name ?? "").localeCompare(
      String(b.player_name ?? ""),
    );
  });

  return {
    season,
    week: resolvedWeek,
    team: teamFilter,
    count: matched.length,
    rows: matched,
    as_of: fetched.asOf,
    source_label: "nflverse public injuries",
    selection: {
      requested: {
        season: filters?.season ?? null,
        week: filters?.week ?? null,
        team: teamFilter,
      },
      resolved: {
        season,
        week: resolvedWeek,
        team: teamFilter,
      },
      used_default: {
        season: filters?.season == null,
        week: filters?.week == null,
        any: filters?.season == null || filters?.week == null,
      },
      latest_available: {
        season,
        week: maxWeek > 0 ? maxWeek : resolvedWeek,
        row_count: matched.length,
        team_count: teamsSeen.size,
      },
      fallback_applied: false,
    },
  };
}

export async function fetchNflPublicRosters(filters?: {
  season?: number;
  week?: number;
  team?: string;
}): Promise<NflPublicIntelResult> {
  const unsupported = unsupportedSeason(filters ?? {}, "rosters");
  if (unsupported) return unsupported;
  const season = resolveSeason(filters?.season);
  const teamFilter = filters?.team ? cleanTeam(filters.team) : null;

  const [rostersFetched, injuriesFetched] = await Promise.all([
    fetchCsvCached(NFLVERSE_ROSTER_URL(season)),
    fetchCsvCached(NFLVERSE_INJURIES_URL(season)).catch(() => null),
  ]);

  if (!rostersFetched) {
    return {
      season: null,
      week: null,
      team: teamFilter,
      count: 0,
      rows: [],
      as_of: null,
      source_label: "nflverse public rosters",
      error: "Live NFL roster data is temporarily unavailable.",
    };
  }

  // Index latest-week injury report by gsis_id and (team|name)
  const injuryById = new Map<
    string,
    { report_status: string | null; injury: string | null }
  >();
  const injuryByName = new Map<
    string,
    { report_status: string | null; injury: string | null }
  >();
  if (injuriesFetched) {
    let maxInjWeek = 0;
    for (const r of injuriesFetched.rows) {
      const w = parseIntOrNull(r.week);
      if (w !== null && w > maxInjWeek) maxInjWeek = w;
    }
    for (const r of injuriesFetched.rows) {
      if (maxInjWeek > 0 && parseIntOrNull(r.week) !== maxInjWeek) continue;
      const entry = {
        report_status: r.report_status || null,
        injury: injurySummary(r),
      };
      if (r.gsis_id) injuryById.set(r.gsis_id, entry);
      const t = cleanTeam(r.team);
      const nameKey = `${t}|${(r.full_name ?? "").toLowerCase()}`;
      if (t && r.full_name) injuryByName.set(nameKey, entry);
    }
  }

  let latestRosterWeek = 0;
  for (const r of rostersFetched.rows) {
    const w = parseIntOrNull(r.week);
    if (w !== null && w > latestRosterWeek) latestRosterWeek = w;
  }
  const teamsSeen = new Set<string>();
  const matched: NflPublicIntelRow[] = [];

  for (const r of rostersFetched.rows) {
    const status = (r.status ?? "").toUpperCase();
    if (!ACTIVE_ROSTER_STATUSES.has(status)) continue;
    if (parseIntOrNull(r.week) !== latestRosterWeek) continue;

    const team = cleanTeam(r.team);
    if (!team) continue;
    teamsSeen.add(team);
    if (teamFilter && team !== teamFilter) continue;

    const w = parseIntOrNull(r.week);

    const fullName =
      r.full_name || `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim();
    if (!fullName) continue;

    const inj =
      (r.gsis_id ? injuryById.get(r.gsis_id) : undefined) ??
      injuryByName.get(`${team}|${fullName.toLowerCase()}`);

    const jersey = parseIntOrNull(r.jersey_number);

    matched.push({
      season,
      week: w,
      team,
      position: r.depth_chart_position || r.position || null,
      player_name: fullName,
      jersey_number: jersey,
      depth_slot: r.depth_chart_position || r.position || null,
      depth_order: null,
      role_confidence: null,
      report_status: injuriesFetched
        ? (inj?.report_status ?? null)
        : "Temporarily unavailable",
      injury: injuriesFetched
        ? (inj?.injury ?? null)
        : "Temporarily unavailable",
      status: status || null,
      player_id: r.gsis_id || null,
    });
  }

  matched.sort((a, b) => {
    const t = String(a.team ?? "").localeCompare(String(b.team ?? ""));
    if (t !== 0) return t;
    const pos = String(a.position ?? "").localeCompare(
      String(b.position ?? ""),
    );
    if (pos !== 0) return pos;
    return String(a.player_name ?? "").localeCompare(
      String(b.player_name ?? ""),
    );
  });

  const resolvedWeek = latestRosterWeek > 0 ? latestRosterWeek : null;

  return {
    season,
    week: resolvedWeek,
    team: teamFilter,
    count: matched.length,
    rows: matched,
    as_of: rostersFetched.asOf,
    injury_as_of: injuriesFetched?.asOf ?? null,
    ...(injuriesFetched
      ? {}
      : { injuries_error: "Live NFL injury data is temporarily unavailable." }),
    source_label: "nflverse public rosters",
    selection: {
      requested: {
        season: filters?.season ?? null,
        week: filters?.week ?? null,
        team: teamFilter,
      },
      resolved: {
        season,
        week: resolvedWeek,
        team: teamFilter,
      },
      used_default: {
        season: filters?.season == null,
        week: filters?.week == null,
        any: filters?.season == null || filters?.week == null,
      },
      latest_available: {
        season,
        week: resolvedWeek,
        row_count: matched.length,
        team_count: teamsSeen.size,
      },
      fallback_applied: false,
    },
  };
}
