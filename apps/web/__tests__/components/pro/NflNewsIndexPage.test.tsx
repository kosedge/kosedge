import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/nfl-espn-news", () => ({
  isNflLiveNewsWireEnabled: () =>
    process.env.NFL_LIVE_NEWS_WIRE_ENABLED === "true",
  fetchLiveNflNews: vi.fn(async () => ({
    items: [
      {
        id: "1",
        headline: "News headline",
        description: "Third-party summary that must not render",
        published: null,
        href: "https://www.espn.com/nfl/1",
        source: "espn-news",
        sourceLabel: "ESPN",
      },
    ],
    asOf: "2027-01-02T00:00:00.000Z",
    sources: ["ESPN"],
    unavailable: false,
  })),
}));
vi.mock("@/lib/nfl-news-updates", () => ({
  getAllNflNewsUpdates: () => [
    {
      slug: "archive-1",
      href: "/archive-1",
      publishedAt: "2026-07-29",
      title: "Archived camp brief",
      excerpt: "Archived excerpt",
    },
  ],
}));
vi.mock("@/lib/article-sectionizer", () => ({
  formatArticleAttribution: () => "",
}));

import NflNewsIndexPage from "@/app/(pro)/pro/nfl/news/page";
import { fetchLiveNflNews } from "@/lib/nfl-espn-news";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("NFL news page", () => {
  it("shows only archived briefs and fetches nothing when the wire is off", async () => {
    vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", "");
    render(await NflNewsIndexPage());
    expect(fetchLiveNflNews).not.toHaveBeenCalled();
    expect(screen.queryByText("News headline")).not.toBeInTheDocument();
    expect(screen.queryByText("Live NFL News Wire")).not.toBeInTheDocument();
    expect(screen.getByText("Archived camp brief")).toBeInTheDocument();
    expect(
      screen.getByText("Archived KosEdge Desk Briefs (July–August 2026 Camp)"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Thin edges stay Pass/i)).not.toBeInTheDocument();
  });

  it("shows per-feed unavailable notices", async () => {
    vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", "true");
    vi.mocked(fetchLiveNflNews).mockResolvedValueOnce({
      items: [
        {
          id: "2",
          headline: "RotoWire headline",
          description: "",
          published: null,
          href: "https://www.rotowire.com/nfl/player/x",
          source: "rotowire-rss",
          sourceLabel: "RotoWire",
        },
      ],
      asOf: null,
      sources: ["RotoWire"],
      unavailableSources: ["ESPN", "ProFootballTalk"],
      unavailable: false,
    });
    render(await NflNewsIndexPage());
    expect(
      screen.getByText("ESPN news is temporarily unavailable."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("ProFootballTalk news is temporarily unavailable."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Source: RotoWire · player page"),
    ).toBeInTheDocument();
  });

  it("labels third-party headlines without model pick language", async () => {
    vi.stubEnv("NFL_LIVE_NEWS_WIRE_ENABLED", "true");
    render(await NflNewsIndexPage());
    expect(screen.getByText(/Source: ESPN/)).toBeInTheDocument();
    expect(
      screen.queryByText("Third-party summary that must not render"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Headlines link to original sources."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Thin edges stay Pass/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /News headline/ })).toHaveAttribute(
      "href",
      "https://www.espn.com/nfl/1",
    );
  });
});
