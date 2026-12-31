/**
 * Same-origin relative callbacks only. Blocks protocol-relative,
 * encoded-separator, and external URLs so post-login redirects cannot
 * leave the site.
 */

const AUTH_LOOP_PREFIXES = [
  "/auth/signin",
  "/auth/signup",
  "/auth/error",
] as const;

/** Dummy base so `new URL(relative, base)` is origin-stable in tests and browsers. */
const SAFE_CALLBACK_BASE = "https://kosedge.invalid";

const CONTROL_OR_WHITESPACE = /[\u0000-\u001F\u007F\s]/;

function fullyDecode(raw: string): string | null {
  let current = raw;
  for (let i = 0; i < 8; i += 1) {
    try {
      const next = decodeURIComponent(current);
      if (next === current) return current;
      current = next;
    } catch {
      return null;
    }
  }
  return null;
}

function hasUnsafeChars(value: string): boolean {
  return CONTROL_OR_WHITESPACE.test(value) || value.includes("\\");
}

export function safeAuthCallbackUrl(
  raw: string | null | undefined,
  fallback: string,
): string {
  if (!raw) return fallback;

  const decoded = fullyDecode(raw);
  if (decoded == null) return fallback;
  if (hasUnsafeChars(raw) || hasUnsafeChars(decoded)) return fallback;

  let parsed: URL;
  try {
    parsed = new URL(decoded, SAFE_CALLBACK_BASE);
  } catch {
    return fallback;
  }

  const base = new URL(SAFE_CALLBACK_BASE);
  if (parsed.origin !== base.origin) return fallback;
  if (parsed.protocol !== base.protocol) return fallback;
  if (parsed.username !== "" || parsed.password !== "") return fallback;
  // Exactly one leading "/" — not "//" or "/\".
  if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) {
    return fallback;
  }
  if (parsed.pathname.includes("\\")) return fallback;
  if (decoded.startsWith("//") || decoded.startsWith("/\\")) return fallback;

  const pathOnly = parsed.pathname;
  if (
    AUTH_LOOP_PREFIXES.some(
      (prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`),
    )
  ) {
    return fallback;
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}
