export function readClientIp(req: Request): string {
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp?.trim()) return cfIp.trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp?.trim()) return realIp.trim();
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded
      .split(",")
      .map((part) => part.trim())
      .find(Boolean);
    if (first) return first;
  }
  return "unknown";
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
