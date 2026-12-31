import { getSport, resolveSportKey, type SportKey } from "@/lib/sports";

/** Sports with a public desk PLAY/LEAN ledger. Others are known but untracked. */
export const TRACKED_RECORD_SPORTS: SportKey[] = ["cfb", "nfl"];

export type RecordSportTrackingState =
  | "tracked"
  | "not_yet_tracked"
  | "unknown";

export function recordSportTrackingState(
  sport: string | null | undefined,
): RecordSportTrackingState {
  const key = resolveSportKey(sport);
  if (!key) return "unknown";
  if (TRACKED_RECORD_SPORTS.includes(key as SportKey)) return "tracked";
  if (getSport(key)) return "not_yet_tracked";
  return "unknown";
}
