import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import OddsCompareBoard from "@/components/OddsCompareBoard";
import {
  ODDS_CARRIED_NOT_LIVE_COPY,
  ODDS_EMPTY_COPY,
  ODDS_UNAVAILABLE_COPY,
} from "@/lib/odds-freshness";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubCompare(payload: unknown, ok = true, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok,
      status,
      json: async () => payload,
    }),
  );
}

describe("OddsCompareBoard freshness UI", () => {
  it("does not present empty carried books as live", async () => {
    stubCompare({
      rows: [],
      books: [
        { key: "draftkings", label: "DraftKings", feedStatus: "carried" },
        { key: "fanduel", label: "FanDuel", feedStatus: "carried" },
      ],
      asOf: null,
      bookAsOf: [],
      quoteStatus: "empty",
    });
    render(<OddsCompareBoard sportKey="nba" sportName="NBA" />);
    expect(await screen.findByTestId("odds-compare-empty")).toHaveTextContent(
      ODDS_EMPTY_COPY,
    );
    expect(screen.getByTestId("odds-compare-board")).toHaveAttribute(
      "data-quote-status",
      "empty",
    );
    expect(
      screen.getByTestId("odds-compare-carried-not-live"),
    ).toHaveTextContent(ODDS_CARRIED_NOT_LIVE_COPY);
    expect(screen.queryByTestId("odds-compare-table")).not.toBeInTheDocument();
    expect(screen.queryByText(/DraftKings/)).not.toBeInTheDocument();
  });

  it("shows unavailable copy on a 503 and never a live table", async () => {
    stubCompare(
      { error: "Odds temporarily unavailable.", quoteStatus: "unavailable" },
      false,
      503,
    );
    render(
      <OddsCompareBoard sportKey="ncaam" sportName="College Basketball" />,
    );
    expect(await screen.findByTestId("odds-compare-error")).toHaveTextContent(
      ODDS_UNAVAILABLE_COPY,
    );
    expect(screen.getByTestId("odds-compare-board")).toHaveAttribute(
      "data-quote-status",
      "unavailable",
    );
    expect(screen.queryByTestId("odds-compare-table")).not.toBeInTheDocument();
  });
});
