import { beforeEach, describe, expect, it, vi } from "vitest";
import { insightAudienceFromProState } from "@/lib/insights/publishing/audience";
import {
  evaluateInsightForReaders,
  getDefaultPublishContext,
} from "@/lib/insights/publishing";
import { isPublicProPath } from "@/lib/pro-public-paths";

const { headersGet, redirect, getProAccessState } = vi.hoisted(() => ({
  headersGet: vi.fn<(name: string) => string | null>(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
  getProAccessState: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => ({
    get: headersGet,
  })),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirect(url),
}));

vi.mock("@/lib/auth/pro", () => ({
  getProAccessState: () => getProAccessState(),
}));

const { default: ProRootLayout } = await import("@/app/(pro)/pro/layout");

const CALCULATOR_PATHS = [
  "/pro/tools/market-calculator",
  "/pro/nba/calculator",
  "/pro/ncaam/calculator",
];

function pathnameHeader(path: string) {
  headersGet.mockImplementation((name: string) =>
    name === "x-pathname" ? path : null,
  );
}

describe("market calculator and Insights access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    redirect.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT ${url}`);
    });
  });

  it("keeps calculator routes behind the Pro layout wall", () => {
    for (const path of CALCULATOR_PATHS) {
      expect(isPublicProPath(path)).toBe(false);
    }
  });

  it("redirects anonymous users to sign-in", async () => {
    pathnameHeader("/pro/nba/calculator");
    getProAccessState.mockResolvedValue("unauthenticated");
    await expect(ProRootLayout({ children: "calc" })).rejects.toThrow(
      /^NEXT_REDIRECT \/auth\/signin\?callbackUrl=/,
    );
  });

  it("redirects signed-in free users to /pricing", async () => {
    pathnameHeader("/pro/tools/market-calculator");
    getProAccessState.mockResolvedValue("forbidden");
    await expect(ProRootLayout({ children: "calc" })).rejects.toThrow(
      "NEXT_REDIRECT /pricing",
    );
  });

  it("renders calculator children when authorized", async () => {
    pathnameHeader("/pro/ncaam/calculator");
    getProAccessState.mockResolvedValue("authorized");
    const el = await ProRootLayout({ children: "calc" });
    expect(el).toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("maps Pro access states onto Insights audiences", () => {
    expect(insightAudienceFromProState("unauthenticated")).toBe("anonymous");
    expect(insightAudienceFromProState("forbidden")).toBe("free");
    expect(insightAudienceFromProState("authorized")).toBe("pro");
  });

  it("fail-closes NBA and CBB Pro note bodies when the source is none", () => {
    for (const slug of ["nba-process-note-thin-slate", "cbb-market-vs-power"]) {
      for (const audience of ["anonymous", "free", "pro"] as const) {
        const view = evaluateInsightForReaders(slug, audience, {
          ...getDefaultPublishContext(),
          proBodySource: "none",
        });
        expect(view.ok, slug).toBe(true);
        if (!view.ok) continue;
        expect(view.bodyWithheld).toBe(true);
        expect(view.article.sections).toEqual([]);
        if (audience === "pro") {
          expect(view.bodyRedacted).toBe(false);
        } else {
          expect(view.bodyRedacted).toBe(true);
        }
      }
    }
  });
});
