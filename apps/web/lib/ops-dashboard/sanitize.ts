/** Keys that must never appear in a staff-dashboard payload. */
const SECRET_KEY =
  /(secret|password|passwd|token|authorization|credential|cookie|api[_-]?key|odds_api)/i;

const SECRET_VALUE =
  /^(sk_live_|sk_test_|rk_live_|rk_test_|whsec_|xox[baprs]-|ghp_|github_pat_)/i;

function redactKey(key: string): boolean {
  return SECRET_KEY.test(key);
}

function redactString(value: string): string {
  if (SECRET_VALUE.test(value.trim())) return "[redacted]";
  return value;
}

/**
 * Strip secret-shaped keys and values from a JSON-able tree.
 * Used as a last line of defense before rendering or returning JSON.
 */
export function sanitizeOpsPayload<T>(value: T): T {
  return walk(value) as T;
}

function walk(value: unknown): unknown {
  if (value == null) return value;
  if (typeof value === "string") return redactString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.map(walk);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (redactKey(key)) {
        out[key] = "[redacted]";
        continue;
      }
      out[key] = walk(child);
    }
    return out;
  }
  return undefined;
}

export function assertNoSecretMaterial(payload: unknown): void {
  const json = JSON.stringify(payload);
  if (SECRET_VALUE.test(json)) {
    throw new Error("ops snapshot contained a secret-shaped value");
  }
}
