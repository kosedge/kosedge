import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * DB-backed preference and retention stores, with Prisma mocked.
 * Proves: every query is keyed by the signed-in user's id (isolation),
 * deletes are scoped by userId, and DB failures fail soft with a clear
 * 503 message instead of losing data silently. Real cascade behaviour is
 * proven on disposable PG18 (see TEST_EVIDENCE.md).
 */

const db = vi.hoisted(() => ({
  userPreference: { findUnique: vi.fn(), upsert: vi.fn() },
  retentionWatchlistItem: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    deleteMany: vi.fn(),
  },
  retentionAlertRule: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  },
  userRetentionPrefs: { findUnique: vi.fn(), upsert: vi.fn() },
}));

vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/auth/pro", () => ({ getProAccessState: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

import { getProAccessState } from "@/lib/auth/pro";
import { auth } from "@/lib/auth";
import { GET, PUT } from "@/app/api/pro/preferences/route";
import { PrismaPreferenceStore } from "@/lib/preferences/prisma-store";
import { PreferenceStoreUnavailableError } from "@/lib/preferences/backend";
import { PrismaRetentionStore } from "@/lib/retention/prisma-store";
import { RetentionNotFoundError } from "@/lib/retention/errors";

const now = new Date("2027-01-02T02:00:00.000Z");
const prefRow = (userId: string, sports: string[]) => ({
  id: "pref_" + userId,
  userId,
  sports,
  oddsFormat: "DECIMAL",
  timezone: "America/Chicago",
  onboardingCompletedAt: now,
  createdAt: now,
  updatedAt: now,
});

beforeEach(() => {
  for (const model of Object.values(db)) {
    for (const fn of Object.values(model))
      (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  vi.mocked(getProAccessState).mockResolvedValue("authorized");
});

describe("PrismaPreferenceStore isolation", () => {
  it("reads only the signed-in user's row", async () => {
    db.userPreference.findUnique.mockImplementation(
      async ({ where }: { where: { userId: string } }) =>
        where.userId === "user-a" ? prefRow("user-a", ["nba"]) : null,
    );
    const store = new PrismaPreferenceStore();
    await expect(store.get("user-a")).resolves.toMatchObject({
      userId: "user-a",
      sports: ["nba"],
      oddsFormat: "decimal",
    });
    await expect(store.get("user-b")).resolves.toBeNull();
    expect(db.userPreference.findUnique).toHaveBeenNthCalledWith(1, {
      where: { userId: "user-a" },
    });
    expect(db.userPreference.findUnique).toHaveBeenNthCalledWith(2, {
      where: { userId: "user-b" },
    });
  });

  it("writes only the signed-in user's row", async () => {
    db.userPreference.upsert.mockImplementation(
      async ({ where }: { where: { userId: string } }) =>
        prefRow(where.userId, ["mlb"]),
    );
    const store = new PrismaPreferenceStore();
    await store.save("user-b", {
      sports: ["mlb"],
      oddsFormat: "decimal",
      timezone: "America/Chicago",
    });
    const arg = db.userPreference.upsert.mock.calls[0][0];
    expect(arg.where).toEqual({ userId: "user-b" });
    expect(arg.create.userId).toBe("user-b");
    expect(arg.create.oddsFormat).toBe("DECIMAL");
  });

  it("never queries for synthetic preview ids", async () => {
    const store = new PrismaPreferenceStore();
    await expect(store.get("pro-preview")).resolves.toBeNull();
    expect(db.userPreference.findUnique).not.toHaveBeenCalled();
    await expect(
      store.save("pro-preview", {
        sports: ["mlb"],
        oddsFormat: "decimal",
        timezone: "UTC",
      }),
    ).rejects.toBeInstanceOf(PreferenceStoreUnavailableError);
  });

  it("fails soft when the database is unavailable", async () => {
    db.userPreference.findUnique.mockRejectedValue(
      Object.assign(new Error("connect ECONNREFUSED"), {
        code: "ECONNREFUSED",
      }),
    );
    db.userPreference.upsert.mockRejectedValue(
      new Error("Can't reach database server"),
    );
    const store = new PrismaPreferenceStore();
    await expect(store.get("user-a")).rejects.toBeInstanceOf(
      PreferenceStoreUnavailableError,
    );
    await expect(
      store.save("user-a", {
        sports: ["mlb"],
        oddsFormat: "decimal",
        timezone: "UTC",
      }),
    ).rejects.toThrow(/could not be reached/);
  });
});

describe("/api/pro/preferences with the DB store", () => {
  it("returns 503 with a clear message and saved:false when the DB is down", async () => {
    const prev = process.env.PREFERENCE_STORE;
    process.env.PREFERENCE_STORE = "db";
    try {
      vi.mocked(auth).mockResolvedValue({ user: { id: "user-a" } } as never);
      db.userPreference.upsert.mockRejectedValue(new Error("db down"));
      db.userPreference.findUnique.mockRejectedValue(new Error("db down"));
      const put = await PUT(
        new Request("http://localhost/api/pro/preferences", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sports: ["nba"],
            oddsFormat: "american",
            timezone: "UTC",
          }),
        }),
      );
      expect(put.status).toBe(503);
      const putBody = (await put.json()) as {
        error: string;
        saved: boolean;
        code: string;
      };
      expect(putBody.saved).toBe(false);
      expect(putBody.code).toBe("PREFERENCES_UNAVAILABLE");
      expect(putBody.error).toMatch(/could not be reached/);
      expect(putBody.error).toMatch(/not changed/);

      const get = await GET();
      expect(get.status).toBe(503);
      const getBody = (await get.json()) as { error: string };
      expect(getBody.error).toMatch(/temporarily unavailable/);
    } finally {
      process.env.PREFERENCE_STORE = prev;
    }
  });

  it("reports store db and the session user's data on success", async () => {
    const prev = process.env.PREFERENCE_STORE;
    process.env.PREFERENCE_STORE = "db";
    try {
      vi.mocked(auth).mockResolvedValue({ user: { id: "user-a" } } as never);
      db.userPreference.findUnique.mockResolvedValue(
        prefRow("user-a", ["nba"]),
      );
      const get = await GET();
      expect(get.status).toBe(200);
      const body = (await get.json()) as {
        store: string;
        preferences: { userId: string };
      };
      expect(body.store).toBe("db");
      expect(body.preferences.userId).toBe("user-a");
      expect(db.userPreference.findUnique).toHaveBeenCalledWith({
        where: { userId: "user-a" },
      });
    } finally {
      process.env.PREFERENCE_STORE = prev;
    }
  });
});

describe("PrismaRetentionStore isolation", () => {
  const wl = (id: string, userId: string) => ({
    id,
    userId,
    kind: "TEAM",
    sportKey: "cfb",
    targetId: "t1",
    label: "Team",
    createdAt: now,
    updatedAt: now,
  });

  it("lists watchlist and alert rules filtered by userId", async () => {
    db.retentionWatchlistItem.findMany.mockResolvedValue([]);
    db.retentionAlertRule.findMany.mockResolvedValue([]);
    const repo = new PrismaRetentionStore();
    await repo.listWatchlist("user-b");
    await repo.listAlertRules("user-b");
    expect(db.retentionWatchlistItem.findMany.mock.calls[0][0].where).toEqual({
      userId: "user-b",
    });
    expect(db.retentionAlertRule.findMany.mock.calls[0][0].where).toEqual({
      userId: "user-b",
    });
  });

  it("cannot remove another user's watchlist item or alert rule", async () => {
    // Row belongs to user-a; user-b asks to delete it. The lookup is scoped
    // by (id, userId), so it finds nothing and nothing is deleted.
    db.retentionWatchlistItem.findFirst.mockImplementation(
      async ({ where }: { where: { id: string; userId: string } }) =>
        where.userId === "user-a" && where.id === "wl-a"
          ? wl("wl-a", "user-a")
          : null,
    );
    db.retentionAlertRule.findFirst.mockResolvedValue(null);
    const repo = new PrismaRetentionStore();
    await expect(repo.removeWatchlist("user-b", "wl-a")).rejects.toBeInstanceOf(
      RetentionNotFoundError,
    );
    expect(db.retentionWatchlistItem.findFirst).toHaveBeenCalledWith({
      where: { id: "wl-a", userId: "user-b" },
    });
    expect(db.retentionWatchlistItem.deleteMany).not.toHaveBeenCalled();

    await expect(repo.removeAlertRule("user-b", "ar-a")).rejects.toBeInstanceOf(
      RetentionNotFoundError,
    );
    await expect(
      repo.updateAlertRule("user-b", "ar-a", { enabled: false }),
    ).rejects.toBeInstanceOf(RetentionNotFoundError);
    expect(db.retentionAlertRule.updateMany).not.toHaveBeenCalled();
    expect(db.retentionAlertRule.deleteMany).not.toHaveBeenCalled();
  });

  it("deletes own item scoped by userId", async () => {
    db.retentionWatchlistItem.findFirst.mockResolvedValue(wl("wl-a", "user-a"));
    db.retentionWatchlistItem.deleteMany.mockResolvedValue({ count: 1 });
    const repo = new PrismaRetentionStore();
    await repo.removeWatchlist("user-a", "wl-a");
    expect(db.retentionWatchlistItem.deleteMany).toHaveBeenCalledWith({
      where: { id: "wl-a", userId: "user-a" },
    });
  });

  it("reads retention prefs by userId and returns defaults without writing", async () => {
    db.userRetentionPrefs.findUnique.mockResolvedValue(null);
    const repo = new PrismaRetentionStore();
    const prefs = await repo.getPrefs("user-b");
    expect(prefs.userId).toBe("user-b");
    expect(db.userRetentionPrefs.findUnique).toHaveBeenCalledWith({
      where: { userId: "user-b" },
    });
    expect(db.userRetentionPrefs.upsert).not.toHaveBeenCalled();
  });

  it("fails soft with 503 when the database is unavailable", async () => {
    db.retentionWatchlistItem.findMany.mockRejectedValue(new Error("db down"));
    const repo = new PrismaRetentionStore();
    await expect(repo.listWatchlist("user-a")).rejects.toMatchObject({
      status: 503,
      name: "RetentionStoreUnavailableError",
    });
  });
});
