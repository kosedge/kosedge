import { hashWaitlistEmail } from "./tokens";
import type { ConfirmationIntent, WaitlistMailer } from "./types";

/**
 * Draft mailer: records a hashed confirmation intent and never sends.
 * No provider SDK. No SMTP. No HTTP. Token is not persisted in the outbox.
 */
export class NoopWaitlistMailer implements WaitlistMailer {
  private readonly recorded: ConfirmationIntent[] = [];

  async enqueueConfirmation(input: {
    email: string;
    token: string;
  }): Promise<void> {
    void input.token;
    this.recorded.push({
      kind: "confirmation",
      toHash: hashWaitlistEmail(input.email),
      createdAt: new Date().toISOString(),
    });
  }

  intents(): readonly ConfirmationIntent[] {
    return this.recorded.slice();
  }

  clear(): void {
    this.recorded.length = 0;
  }
}

let defaultMailer: NoopWaitlistMailer | null = null;

export function getWaitlistMailer(): NoopWaitlistMailer {
  if (!defaultMailer) defaultMailer = new NoopWaitlistMailer();
  return defaultMailer;
}

/** Test helper. Production code should not call this. */
export function resetWaitlistMailer(): void {
  defaultMailer?.clear();
  defaultMailer = new NoopWaitlistMailer();
}
