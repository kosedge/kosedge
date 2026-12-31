/**
 * Browser same-origin check for cookie-authenticated account mutations.
 * Fail-closed when Origin and Referer are both missing. Does not read env.
 */

export const CSRF_REJECT_CODE = "CSRF";

const CROSS_SITE = new Set(["cross-site", "same-site"]);

function requestOrigins(req: Request): Set<string> {
  const url = new URL(req.url);
  const origins = new Set<string>([url.origin]);
  const host = req.headers.get("host")?.split(",")[0]?.trim();
  if (host) {
    origins.add(`${url.protocol}//${host}`);
  }
  const forwardedHost = req.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProto = req.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    ?.replace(/:$/, "");
  if (forwardedHost) {
    const proto = forwardedProto || url.protocol.replace(":", "");
    origins.add(`${proto}://${forwardedHost}`);
  }
  return origins;
}

function headerOrigin(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === "null") return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

/**
 * True only when the request looks like a same-origin browser call.
 * Rejects Sec-Fetch-Site cross-site / same-site (subdomain) even if Origin matches.
 */
export function isSameOriginBrowserRequest(req: Request): boolean {
  const fetchSite = req.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && CROSS_SITE.has(fetchSite)) return false;

  const allowed = requestOrigins(req);
  const origin = headerOrigin(req.headers.get("origin"));
  if (origin) return allowed.has(origin);

  const referer = headerOrigin(req.headers.get("referer"));
  if (referer) return allowed.has(referer);

  return false;
}
