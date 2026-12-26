import "server-only";
import { secretsEqual } from "@/lib/auth/secret-compare";

/**
 * Vercel cron Bearer token. Fail closed in production when CRON_SECRET is unset.
 * Preview / local: allow only when NODE_ENV !== "production".
 */
export function authorizeCron(req: Request): boolean {
  const secret = (process.env.CRON_SECRET || "").trim();
  if (secret) {
    const header = req.headers.get("authorization") || "";
    const prefix = "Bearer ";
    if (!header.startsWith(prefix)) return false;
    return secretsEqual(header.slice(prefix.length), secret);
  }
  return process.env.NODE_ENV !== "production";
}
