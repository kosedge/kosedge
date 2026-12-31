/**
 * Platform-trusted client IP.
 *
 * Trust assumption: Vercel overwrites `x-real-ip` and
 * `x-vercel-forwarded-for` with the connecting client. Cloudflare overwrites
 * `cf-connecting-ip`. Prefer those. Left-most `x-forwarded-for` is last
 * resort and is spoofable when the platform does not overwrite it.
 */
export function readTrustedClientIp(headers: Headers): string {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const vercelForwarded = headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const first = vercelForwarded
      .split(",")
      .map((part) => part.trim())
      .find(Boolean);
    if (first) return first;
  }

  const cfIp = headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded
      .split(",")
      .map((part) => part.trim())
      .find(Boolean);
    if (first) return first;
  }

  return "unknown";
}

export function readClientIp(req: Request): string {
  return readTrustedClientIp(req.headers);
}

export async function readJsonObject(
  req: Request,
): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await req.json();
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
  } catch {
    // Invalid JSON is treated as empty so we can return a validation error.
  }
  return {};
}

export function tokenFromRequest(
  req: Request,
  body: Record<string, unknown>,
): string {
  if (typeof body.token === "string") return body.token;
  const url = new URL(req.url);
  return url.searchParams.get("token") ?? "";
}
