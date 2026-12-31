import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryPreferenceStore } from "@/lib/preferences";

vi.mock("@/lib/auth/pro", () => ({
  getProAccessState: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

import { getProAccessState } from "@/lib/auth/pro";
import { auth } from "@/lib/auth";
import { GET, PUT } from "@/app/api/pro/preferences/route";

describe("GET/PUT /api/pro/preferences", () => {
  beforeEach(() => {
    memoryPreferenceStore.clear();
    vi.mocked(getProAccessState).mockReset();
    vi.mocked(auth).mockReset();
  });

  it("rejects unauthenticated callers", async () => {
    vi.mocked(getProAccessState).mockResolvedValue("unauthenticated");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("writes only to the memory store", async () => {
    vi.mocked(getProAccessState).mockResolvedValue("authorized");
    vi.mocked(auth).mockResolvedValue({
      user: { id: "pro-user" },
    } as never);

    const res = await PUT(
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
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      store: string;
      preferences: { userId: string; sports: string[] };
    };
    expect(body.store).toBe("memory");
    expect(body.preferences.userId).toBe("pro-user");
    expect(body.preferences.sports).toEqual(["nba"]);
    await expect(memoryPreferenceStore.get("pro-user")).resolves.toMatchObject({
      sports: ["nba"],
    });
  });
});
