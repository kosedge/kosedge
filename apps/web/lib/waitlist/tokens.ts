import { createHash, randomBytes } from "node:crypto";

const TOKEN_BYTES = 32;

export function generateWaitlistToken(): string {
  return randomBytes(TOKEN_BYTES).toString("hex");
}

export function generateWaitlistId(): string {
  return randomBytes(16).toString("hex");
}

export function hashWaitlistToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Hash for logs / mailer outbox. Never log raw email. */
export function hashWaitlistEmail(email: string): string {
  return createHash("sha256")
    .update(email.trim().toLowerCase(), "utf8")
    .digest("hex");
}
