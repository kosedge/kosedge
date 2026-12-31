/**
 * Same-origin relative callbacks only. Blocks protocol-relative and
 * external URLs so post-login redirects cannot leave the site.
 */

const AUTH_LOOP_PREFIXES = [
  "/auth/signin",
  "/auth/signup",
  "/auth/error",
] as const;

export function safeAuthCallbackUrl(
  raw: string | null | undefined,
  fallback: string,
): string {
  if (!raw) return fallback;
  let value = raw.trim();
  try {
    value = decodeURIComponent(value);
  } catch {
    return fallback;
  }
  if (!value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (value.includes("://") || value.includes("\\")) return fallback;
  const pathOnly = value.split("?")[0] ?? value;
  if (
    AUTH_LOOP_PREFIXES.some(
      (prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`),
    )
  ) {
    return fallback;
  }
  return value;
}
