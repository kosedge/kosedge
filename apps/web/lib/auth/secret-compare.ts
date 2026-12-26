import { timingSafeEqual } from "node:crypto";

/**
 * Gate B / C10 — constant-time secret compare.
 * Never use `===` / `!==` for INTERNAL_API_SECRET, CRON_SECRET, or preview
 * secrets. Different-length inputs take a dummy compare so we do not throw.
 */
export function secretsEqual(left: string, right: string): boolean {
  const a = Buffer.from(left, "utf8");
  const b = Buffer.from(right, "utf8");
  if (a.length !== b.length) {
    const dummy = a.length > 0 ? a : Buffer.from("0");
    timingSafeEqual(dummy, dummy);
    return false;
  }
  return timingSafeEqual(a, b);
}
