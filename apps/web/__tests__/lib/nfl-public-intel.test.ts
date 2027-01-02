import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  clearNflPublicIntelCache,
  fetchNflPublicInjuries,
  fetchNflPublicRosters,
  parseCsvRecords,
} from "@/lib/nfl-public-intel";

const SAMPLE_ROSTER_CSV = [
  "season,team,position,depth_chart_position,jersey_number,status,full_name,first_name,last_name,gsis_id,week",
  "2026,BUF,QB,QB,17,ACT,Josh Allen,Josh,Allen,00-0034857,17",
  "2026,LA,QB,QB,9,ACT,Matthew Stafford,Matthew,Stafford,00-0026498,17",
  "2026,PIT,QB,QB,8,CUT,Aaron Rodgers,Aaron,Rodgers,00-0023459,12",
  '2026,BUF,WR,WR,14,RES,"Doe, Jane",Jane,Doe,00-0099999,17',
].join("\n");

const SAMPLE_INJURIES_CSV = [
  "season,season_type,game_type,team,week,gsis_id,position,full_name,first_name,last_name,report_primary_injury,report_secondary_injury,report_status,practice_primary_injury,practice_secondary_injury,practice_status",
  "2026,REG,REG,BUF,16,00-0034857,QB,Josh Allen,Josh,Allen,Elbow,,Full,Elbow,,Full Participation",
  "2026,REG,REG,BUF,17,00-0034857,QB,Josh Allen,Josh,Allen,Shoulder,,Questionable,Shoulder,,Limited Participation",
].join("\n");

describe("nfl-public-intel", () => {
  beforeEach(() => {
    clearNflPublicIntelCache();
    vi.restoreAllMocks();
  });

  it("parses RFC-4180 CSV with quoted commas", () => {
    const records = parseCsvRecords(SAMPLE_ROSTER_CSV);
    expect(records).toHaveLength(4);
    expect(records[3]?.full_name).toBe("Doe, Jane");
  });

  it("fetches active nflverse rosters, normalizes team codes, joins latest injuries, and sets as_of", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("roster_2026.csv")) {
        return new Response(SAMPLE_ROSTER_CSV, {
          status: 200,
          headers: { "last-modified": "Fri, 01 Jan 2027 17:04:03 GMT" },
        });
      }
      if (url.includes("injuries_2026.csv")) {
        return new Response(SAMPLE_INJURIES_CSV, {
          status: 200,
          headers: { "last-modified": "Fri, 01 Jan 2027 17:01:15 GMT" },
        });
      }
      return new Response("", { status: 404 });
    });

    const result = await fetchNflPublicRosters({ season: 2026 });
    expect(result.error).toBeUndefined();
    expect(result.season).toBe(2026);
    expect(result.week).toBe(17);
    expect(result.as_of).toBe("2027-01-01T17:04:03.000Z");
    expect(result.source_label).toBe("nflverse public rosters");
    // CUT player Aaron Rodgers and reserve player are excluded
    expect(result.count).toBe(2);
    const teams = result.rows.map((r) => r.team);
    expect(result.rows.map((r) => r.player_name)).toEqual([
      "Josh Allen",
      "Matthew Stafford",
    ]);
    expect(teams).toContain("LAR"); // LA normalized to LAR
    expect(teams).not.toContain("PIT");

    const josh = result.rows.find((r) => r.player_name === "Josh Allen");
    expect(josh?.report_status).toBe("Questionable");
    expect(josh?.injury).toBe("Shoulder");
  });

  it("degrades gracefully with temporarily unavailable when roster source fails", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network down"));

    const result = await fetchNflPublicRosters({ team: "BUF" });
    expect(result.count).toBe(0);
    expect(result.rows).toEqual([]);
    expect(result.as_of).toBeNull();
    expect(result.error).toContain("temporarily unavailable");
  });

  it("fetches latest-week public injuries and handles failure gracefully", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(SAMPLE_INJURIES_CSV, {
        status: 200,
        headers: { "last-modified": "Fri, 01 Jan 2027 17:01:15 GMT" },
      }),
    );

    const okRes = await fetchNflPublicInjuries({ team: "BUF" });
    expect(okRes.week).toBe(17);
    expect(okRes.count).toBe(1);
    expect(okRes.rows[0]?.player_name).toBe("Josh Allen");
    expect(okRes.as_of).toBe("2027-01-01T17:01:15.000Z");

    clearNflPublicIntelCache();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("error", { status: 503 }),
    );

    const failRes = await fetchNflPublicInjuries({ team: "BUF" });
    expect(failRes.count).toBe(0);
    expect(failRes.rows).toEqual([]);
    expect(failRes.error).toContain("temporarily unavailable");
  });
});
