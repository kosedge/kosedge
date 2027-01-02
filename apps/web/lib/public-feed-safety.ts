/** Keep only absolute http(s) links; optionally resolve relative links against a feed origin. */
export function safeHttpUrl(raw: unknown, feedUrl?: string): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  // Reject protocol-relative links and their slash/backslash variants.
  if (
    value.startsWith("//") ||
    value.startsWith("\\") ||
    value.startsWith("/\\")
  )
    return null;
  // Browsers strip tabs/newlines from URLs; reject control characters outright.
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) return null;
  }
  try {
    let parsed: URL;
    if (/^[a-z][a-z\d+.-]*:/i.test(value)) {
      parsed = new URL(value);
    } else if (feedUrl) {
      parsed = new URL(value, new URL(feedUrl).origin + "/");
    } else {
      return null;
    }
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

export const MAX_CSV_BYTES = 5 * 1024 * 1024;
export const MAX_NEWS_BYTES = 1024 * 1024;

/** Read a response body, aborting as soon as it exceeds maxBytes. */
export async function readResponseTextLimited(
  response: Response,
  controller: AbortController,
  maxBytes: number,
): Promise<string> {
  const tooLarge = (cancel: () => Promise<void> | undefined): Error => {
    controller.abort();
    try {
      void cancel()?.catch(() => {});
    } catch {
      // The aborted request is already being discarded.
    }
    return new Error("Upstream response exceeds the allowed size.");
  };

  const declared = Number(response.headers?.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw tooLarge(() => response.body?.cancel());
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        throw tooLarge(() => reader.cancel());
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore lock release errors after a cancelled read.
    }
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/** Return a filtered copy containing only known query parameters. */
export function knownQueryParams(
  request: Request,
  known: readonly string[],
): URLSearchParams | null {
  const source = new URL(request.url).searchParams;
  const filtered = new URLSearchParams();
  for (const key of source.keys()) {
    if (!known.includes(key)) return null;
  }
  for (const key of known) {
    const value = source.get(key);
    if (value !== null) filtered.set(key, value);
  }
  return filtered;
}
