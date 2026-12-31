/**
 * Reader-facing copy. Must stay true for both expiry-derived archives
 * and manual archives (no review date).
 */
export const ARCHIVED_BANNER = "Archived — this note is not current desk copy.";

/** Neutral copy when a Pro body is not served (`none` / private stub). */
export const PRO_ARTICLE_COMING_SOON = "Pro article coming soon";

export const ARCHIVED_METADATA_PREFIX = "Archived — ";

export function prefixArchivedMetadata(text: string): string {
  if (text.startsWith(ARCHIVED_METADATA_PREFIX)) return text;
  return `${ARCHIVED_METADATA_PREFIX}${text}`;
}

export function insightsThisWeekEmptyCopy(args: {
  openFreeCount: number;
  currentProCount: number;
  archivedCount: number;
}): string | null {
  if (args.openFreeCount > 0) return null;
  const parts: string[] = [];
  if (args.currentProCount > 0) {
    parts.push(
      "No open (free) desk notes on the shelf. Current Pro notes are listed below. Doctrine still applies.",
    );
  } else {
    parts.push("No current desk notes on the shelf. Doctrine still applies.");
  }
  if (args.archivedCount > 0) {
    parts.push(
      "Archived notes are listed below and are not current desk copy.",
    );
  }
  return parts.join(" ");
}
