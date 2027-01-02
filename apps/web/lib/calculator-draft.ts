/**
 * LOCAL PROTOTYPE (Stream C rehearsal, Dec 31 2026). Not merged, not deployed.
 *
 * Remembers the educational calculator's last inputs in THIS browser only
 * (localStorage). No server call, no database write, no analytics event.
 * The draft is per browser profile and origin; it is not tied to the account
 * and does not follow the customer to another browser or device.
 */
import {
  CALCULATOR_MARKETS,
  type CalculatorMarket,
} from "@/lib/market-calculator";

export const CALCULATOR_DRAFT_KEY = "kosedge.calculator.last-inputs.v1";
const MAX_LEN = 40;

export type CalculatorDraftBook = {
  label: string;
  sideA: string;
  sideB: string;
};
export type CalculatorDraft = {
  market: CalculatorMarket;
  bookA: CalculatorDraftBook;
  bookB: CalculatorDraftBook;
  savedAt: string;
};

function str(v: unknown): string {
  return typeof v === "string" ? v.slice(0, MAX_LEN) : "";
}

function book(v: unknown, fallbackLabel: string): CalculatorDraftBook {
  const b = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return {
    label: str(b.label) || fallbackLabel,
    sideA: str(b.sideA),
    sideB: str(b.sideB),
  };
}

export function isEmptyDraft(
  d: Pick<CalculatorDraft, "bookA" | "bookB">,
): boolean {
  return ![d.bookA.sideA, d.bookA.sideB, d.bookB.sideA, d.bookB.sideB].some(
    (s) => s.trim().length > 0,
  );
}

export function parseCalculatorDraft(
  raw: string | null,
): CalculatorDraft | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    const market = CALCULATOR_MARKETS.includes(o.market as CalculatorMarket)
      ? (o.market as CalculatorMarket)
      : "spread";
    const draft: CalculatorDraft = {
      market,
      bookA: book(o.bookA, "Book A"),
      bookB: book(o.bookB, "Book B"),
      savedAt: typeof o.savedAt === "string" ? o.savedAt : "",
    };
    return isEmptyDraft(draft) ? null : draft;
  } catch {
    return null;
  }
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function storage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadCalculatorDraft(
  s: StorageLike | null = storage(),
): CalculatorDraft | null {
  if (!s) return null;
  try {
    return parseCalculatorDraft(s.getItem(CALCULATOR_DRAFT_KEY));
  } catch {
    return null;
  }
}

export function saveCalculatorDraft(
  d: Pick<CalculatorDraft, "market" | "bookA" | "bookB">,
  s: StorageLike | null = storage(),
  now: () => Date = () => new Date(),
): void {
  if (!s) return;
  try {
    if (isEmptyDraft(d)) {
      s.removeItem(CALCULATOR_DRAFT_KEY);
      return;
    }
    s.setItem(
      CALCULATOR_DRAFT_KEY,
      JSON.stringify({ ...d, savedAt: now().toISOString() }),
    );
  } catch {
    // Storage blocked or full: the calculator still works without memory.
  }
}

export function clearCalculatorDraft(s: StorageLike | null = storage()): void {
  if (!s) return;
  try {
    s.removeItem(CALCULATOR_DRAFT_KEY);
  } catch {
    // ignore
  }
}
