import { PAGE_DATA_NO_STORE } from "@/lib/page-data-cache";

export const INTERNAL_OPS_ROBOTS = "noindex, nofollow, noarchive";

export const INTERNAL_OPS_HEADERS: Record<string, string> = {
  "Cache-Control": PAGE_DATA_NO_STORE,
  "CDN-Cache-Control": PAGE_DATA_NO_STORE,
  "X-Robots-Tag": INTERNAL_OPS_ROBOTS,
};

/** Staff surface: fail closed to noindex + no-store. */
export function isInternalOpsPath(pathname: string): boolean {
  return (
    pathname === "/internal" ||
    pathname.startsWith("/internal/") ||
    pathname === "/api/internal" ||
    pathname.startsWith("/api/internal/")
  );
}

export function applyInternalOpsHeaders(
  headers: Headers,
  pathname: string,
): void {
  if (!isInternalOpsPath(pathname)) return;
  for (const [key, value] of Object.entries(INTERNAL_OPS_HEADERS)) {
    headers.set(key, value);
  }
}
