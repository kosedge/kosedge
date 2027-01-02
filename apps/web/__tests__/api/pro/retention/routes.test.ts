import { beforeEach, describe, expect, it, vi } from "vitest";

const getProAccessState = vi.fn();
const auth = vi.fn();

vi.mock("@/lib/auth/pro", () => ({
  getProAccessState: () => getProAccessState(),
  isOpenAccessPreviewEnabled: () => false,
}));

vi.mock("@/lib/auth", () => ({
  auth: () => auth(),
}));

import {
  GET as getWatchlist,
  POST as postWatchlist,
} from "@/app/api/pro/retention/watchlist/route";
import { DELETE as deleteWatchlist } from "@/app/api/pro/retention/watchlist/[id]/route";
import {
  GET as getAlerts,
  POST as postAlerts,
} from "@/app/api/pro/retention/alerts/route";
import { POST as previewAlerts } from "@/app/api/pro/retention/alerts/preview/route";
import {
  GET as getPrefs,
  PUT as putPrefs,
} from "@/app/api/pro/retention/preferences/route";
import { GET as getReport } from "@/app/api/pro/retention/report/route";
import { GET as getStatus } from "@/app/api/pro/retention/status/route";
import { resetRetentionRepository } from "@/lib/retention/store";

function jsonReq(url: string, method: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("retention API (Pro gated)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRetentionRepository();
    getProAccessState.mockResolvedValue("authorized");
    auth.mockResolvedValue({ user: { id: "user-1" } });
  });

  it("rejects unauthenticated and non-Pro callers", async () => {
    getProAccessState.mockResolvedValue("unauthenticated");
    const unauth = await getWatchlist();
    expect(unauth.status).toBe(401);

    getProAccessState.mockResolvedValue("forbidden");
    const forbidden = await getWatchlist();
    expect(forbidden.status).toBe(403);
  });

  it("watchlist add/list/remove round-trip", async () => {
    const created = await postWatchlist(
      jsonReq("http://localhost/api/pro/retention/watchlist", "POST", {
        kind: "TEAM",
        sportKey: "cfb",
        targetId: "team_osu",
        label: "Ohio State Buckeyes",
      }),
    );
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { item: { id: string } };

    const listed = await getWatchlist();
    const listedBody = (await listed.json()) as { count: number };
    expect(listed.status).toBe(200);
    expect(listedBody.count).toBe(1);

    const removed = await deleteWatchlist(
      jsonReq("http://localhost/api/pro/retention/watchlist/x", "DELETE"),
      { params: Promise.resolve({ id: createdBody.item.id }) },
    );
    expect(removed.status).toBe(200);
    const after = await getWatchlist();
    expect(((await after.json()) as { count: number }).count).toBe(0);
  });

  it("preferences GET/PUT stay in UserRetentionPrefs namespace", async () => {
    const initial = await getPrefs();
    const initialBody = (await initial.json()) as {
      namespace: string;
      prefs: { defaultSportKey: string };
    };
    expect(initialBody.namespace).toBe("UserRetentionPrefs");
    expect(initialBody.prefs.defaultSportKey).toBe("cfb");

    const updated = await putPrefs(
      jsonReq("http://localhost/api/pro/retention/preferences", "PUT", {
        timezone: "America/Denver",
        weeklyDigestHour: 9,
      }),
    );
    const updatedBody = (await updated.json()) as {
      prefs: { timezone: string; weeklyDigestHour: number };
    };
    expect(updated.status).toBe(200);
    expect(updatedBody.prefs.timezone).toBe("America/Denver");
    expect(updatedBody.prefs.weeklyDigestHour).toBe(9);
  });

  it("alert preview uses synthetic data and does not send", async () => {
    await postWatchlist(
      jsonReq("http://localhost/api/pro/retention/watchlist", "POST", {
        kind: "TEAM",
        sportKey: "cfb",
        targetId: "team_osu",
        label: "Ohio State",
      }),
    );
    await postAlerts(
      jsonReq("http://localhost/api/pro/retention/alerts", "POST", {
        kind: "LINE_MOVE",
        threshold: 1.5,
        sportKey: "cfb",
      }),
    );

    const listed = await getAlerts();
    expect(((await listed.json()) as { count: number }).count).toBe(1);

    const preview = await previewAlerts();
    const body = (await preview.json()) as {
      source: string;
      delivery: { kind: string; sent: boolean; wired: string[] };
      count: number;
    };
    expect(preview.status).toBe(200);
    expect(body.source).toBe("synthetic");
    expect(body.delivery.kind).toBe("noop");
    expect(body.delivery.sent).toBe(false);
    expect(body.delivery.wired).toEqual(["noop"]);
    expect(body.count).toBeGreaterThan(0);
  });

  it("weekly report renders synthetic HTML and is marked unsent", async () => {
    await postWatchlist(
      jsonReq("http://localhost/api/pro/retention/watchlist", "POST", {
        kind: "TEAM",
        sportKey: "cfb",
        targetId: "team_osu",
        label: "Ohio State Buckeyes",
      }),
    );
    const res = await getReport();
    const body = (await res.json()) as {
      html: string;
      sent: boolean;
      delivery: string;
      source: string;
    };
    expect(res.status).toBe(200);
    expect(body.source).toBe("synthetic");
    expect(body.sent).toBe(false);
    expect(body.delivery).toBe("never");
    expect(body.html).toContain("Ohio State Buckeyes");
    expect(body.html).toContain("In-app only");
  });

  it("status endpoint proves memory store + noop-only delivery", async () => {
    const res = await getStatus();
    const body = (await res.json()) as {
      store: string;
      productionDbWrites: boolean;
      delivery: { kind: string; wired: string[]; liveSends: boolean };
      report: { view: string; sent: boolean };
    };
    expect(body.store).toBe("memory");
    expect(body.productionDbWrites).toBe(false);
    expect(body.delivery.kind).toBe("noop");
    expect(body.delivery.wired).toEqual(["noop"]);
    expect(body.delivery.liveSends).toBe(false);
    expect(body.report.view).toBe("in-app");
    expect(body.report.sent).toBe(false);
  });
});
