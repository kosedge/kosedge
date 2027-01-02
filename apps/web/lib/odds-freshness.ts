/**
 * Compare Odds freshness — empty, stale, and unavailable are never live.
 *
 * `carried` on a designated book is a column inventory flag, not a live quote.
 */

export const ODDS_QUOTE_STATUSES = [
  "loading",
  "live",
  "stale",
  "empty",
  "unavailable",
] as const;

export type OddsQuoteStatus = (typeof ODDS_QUOTE_STATUSES)[number];

export const ODDS_EMPTY_COPY =
  "No live odds. Empty rows are not a quote. We do not invent prices.";

export const ODDS_UNAVAILABLE_COPY =
  "Odds temporarily unavailable. We do not invent prices.";

export const ODDS_STALE_COPY =
  "Last good snapshot — not a live refresh. As-of stamps above are from that snapshot. We do not invent current numbers.";

export const ODDS_CARRIED_NOT_LIVE_COPY =
  "Carried means the book is on our designated list, not that a live price is posted.";

export type OddsFreshnessBook = {
  feedStatus?: string | null;
};

export type OddsFreshnessPayload = {
  rows?: unknown[] | null;
  asOf?: string | null;
  stale?: boolean;
  quoteStatus?: string | null;
  books?: OddsFreshnessBook[] | null;
};

export type OddsFreshnessInput = {
  loadStatus: "loading" | "ready" | "error";
  payload?: OddsFreshnessPayload | null;
};

function hasAsOf(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export function classifyOddsCompareFreshness(
  input: OddsFreshnessInput,
): OddsQuoteStatus {
  if (input.loadStatus === "loading") return "loading";
  if (input.loadStatus === "error") return "unavailable";

  const payload = input.payload;
  if (!payload) return "unavailable";

  if (payload.quoteStatus === "unavailable") return "unavailable";

  const rows = Array.isArray(payload.rows) ? payload.rows : [];
  const staleFlag = payload.stale === true || payload.quoteStatus === "stale";
  if (staleFlag) {
    return rows.length > 0 && hasAsOf(payload.asOf) ? "stale" : "empty";
  }

  if (rows.length === 0 || !hasAsOf(payload.asOf)) return "empty";
  return "live";
}

export function isLiveOddsQuote(status: OddsQuoteStatus): boolean {
  return status === "live";
}

/** Designated `carried` books with no rows — never treat as a live board. */
export function payloadHasCarriedWithoutQuotes(
  payload: OddsFreshnessPayload | null | undefined,
): boolean {
  if (!payload) return false;
  const rows = Array.isArray(payload.rows) ? payload.rows : [];
  if (rows.length > 0) return false;
  const books = Array.isArray(payload.books) ? payload.books : [];
  return books.some((book) => book.feedStatus === "carried");
}

export function oddsQuoteStatusForPayload(
  payload: OddsFreshnessPayload,
): Exclude<OddsQuoteStatus, "loading"> {
  return classifyOddsCompareFreshness({
    loadStatus: "ready",
    payload,
  }) as Exclude<OddsQuoteStatus, "loading">;
}
