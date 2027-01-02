/**
 * Browser same-origin check for cookie-authenticated account mutations.
 * Allowed origins are server configuration only — never Host / X-Forwarded-*.
 */

import { getBillingOrigin } from "@/lib/billing/config";
import { SITE_ORIGIN } from "@/lib/seo";

export const CSRF_REJECT_CODE = "CSRF";

const CROSS_SITE = new Set(["cross-site", "same-site"]);
const LOCAL_DEV_ORIGINS = [
  "http://localhost",
  "http://localhost:3000",
] as const;

function addOrigin(
  allowed: Set<string>,
  value: string | null | undefined,
): void {
  if (!value) return;
  try {
    allowed.add(new URL(value).origin);
  } catch {
    // Ignore unparsable configured values. Do not log them.
  }
}

function addHttpsHostOrigin(
  allowed: Set<string>,
  host: string | undefined,
): void {
  if (typeof host !== "string") return;
  const trimmed = host.trim();
  if (
    !trimmed ||
    trimmed.includes("/") ||
    trimmed.includes("://") ||
    trimmed.includes("\\")
  ) {
    return;
  }
  addOrigin(allowed, `https://${trimmed}`);
}

/**
 * Canonical site/auth origin plus preview/dev extras.
 * VERCEL_URL / VERCEL_BRANCH_URL are added only when VERCEL_ENV === "preview"
 * (fail closed when unset, production, or any other value). Host names only —
 * values are never logged.
 */
export function getAllowedBrowserOrigins(): Set<string> {
  const allowed = new Set<string>();
  addOrigin(allowed, SITE_ORIGIN);
  try {
    addOrigin(allowed, getBillingOrigin());
  } catch {
    // Production without AUTH_URL/SITE_URL: SITE_ORIGIN remains.
  }

  const nodeEnv = process.env.NODE_ENV;
  if (nodeEnv === "development" || nodeEnv === "test") {
    for (const origin of LOCAL_DEV_ORIGINS) allowed.add(origin);
  }

  if (process.env.VERCEL_ENV === "preview") {
    addHttpsHostOrigin(allowed, process.env.VERCEL_URL);
    addHttpsHostOrigin(allowed, process.env.VERCEL_BRANCH_URL);
  }

  return allowed;
}

function originHeaderState(raw: string | null): "absent" | "invalid" | "ok" {
  if (raw == null) return "absent";
  const trimmed = raw.trim();
  if (!trimmed) return "invalid";
  if (trimmed.toLowerCase() === "null") return "invalid";
  try {
    new URL(trimmed);
    return "ok";
  } catch {
    return "invalid";
  }
}

function parseOrigin(value: string): string | null {
  try {
    return new URL(value.trim()).origin;
  } catch {
    return null;
  }
}

/**
 * True only when the request looks like a same-origin browser call.
 * Rejects Sec-Fetch-Site cross-site / same-site even if Origin matches.
 * Origin present but null/unparsable does not fall back to Referer.
 */
export function isSameOriginBrowserRequest(req: Request): boolean {
  const fetchSite = req.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && CROSS_SITE.has(fetchSite)) return false;

  const allowed = getAllowedBrowserOrigins();
  const originState = originHeaderState(req.headers.get("origin"));
  if (originState === "invalid") return false;
  if (originState === "ok") {
    const origin = parseOrigin(req.headers.get("origin") ?? "");
    return origin != null && allowed.has(origin);
  }

  const referer = req.headers.get("referer");
  if (!referer) return false;
  const refererOrigin = parseOrigin(referer);
  return refererOrigin != null && allowed.has(refererOrigin);
}
