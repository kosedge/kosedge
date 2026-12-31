import {
  CFB_EDGE_BOARD_PUBLIC_ENABLED,
  NFL_EDGE_BOARD_PUBLIC_ENABLED,
  isCfbEdgeBoardCustomerEnabled,
  isNflEdgeBoardCustomerEnabled,
} from "@/lib/cfb-edge-board-public";
import { getSportOverviewHref } from "@/lib/sport-pro-nav";
import { SPORTS, type SportKey, sportDisplayLabel } from "@/lib/sports";

export type BoardStatusKind = "coming_soon" | "desk";

export type SportBoardStatus = {
  sport: SportKey;
  label: string;
  kind: BoardStatusKind;
  statusLabel: string;
  detail: string;
  href: string;
};

export function getSportBoardStatus(sport: SportKey): SportBoardStatus {
  const label = sportDisplayLabel(sport);
  const href = getSportOverviewHref(sport);

  if (sport === "nfl") {
    return {
      sport,
      label,
      kind: "coming_soon",
      statusLabel: "Coming Soon",
      detail:
        "NFL public board numbers are not published. Overview stays available; this home does not invent lines, tags, or a record.",
      href,
    };
  }
  if (sport === "cfb") {
    return {
      sport,
      label,
      kind: "coming_soon",
      statusLabel: "Coming Soon",
      detail:
        "CFB public board numbers are not published. Overview stays available; this home does not invent lines, tags, or a record.",
      href,
    };
  }
  return {
    sport,
    label,
    kind: "desk",
    statusLabel: "Research desk",
    detail: `${label} desk is listed. Empty slates stay empty — this home does not invent counts or records.`,
    href,
  };
}

export function getAllSportBoardStatuses(): SportBoardStatus[] {
  return SPORTS.map((s) => getSportBoardStatus(s.key));
}

/** Kill switches remain false on this surface. */
export function footballBoardFlagsAreDark(): boolean {
  return (
    NFL_EDGE_BOARD_PUBLIC_ENABLED === false &&
    CFB_EDGE_BOARD_PUBLIC_ENABLED === false &&
    !isNflEdgeBoardCustomerEnabled() &&
    !isCfbEdgeBoardCustomerEnabled()
  );
}
