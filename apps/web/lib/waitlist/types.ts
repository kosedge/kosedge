export type WaitlistStatus = "pending" | "confirmed" | "unsubscribed";

export type WaitlistEntry = {
  id: string;
  email: string;
  name: string | null;
  foundingMemberInterest: boolean;
  status: WaitlistStatus;
  consentAt: string;
  confirmationTokenHash: string;
  createdAt: string;
  confirmedAt: string | null;
  source: string | null;
};

export type WaitlistJoinInput = {
  email: string;
  name?: string;
  foundingMemberInterest?: boolean;
  consent: boolean;
  /** Honeypot. Must be empty. */
  company?: string;
  source?: string;
};

export type WaitlistJoinResult = {
  ok: true;
  /** Always generic — never reveals whether the email is new. */
  message: string;
};

export type WaitlistConfirmInput = {
  token: string;
};

export type WaitlistConfirmResult =
  | { ok: true; message: string }
  | { ok: false; code: "INVALID_TOKEN"; message: string };

export interface WaitlistStore {
  findByEmail(email: string): Promise<WaitlistEntry | null>;
  findByTokenHash(tokenHash: string): Promise<WaitlistEntry | null>;
  insert(entry: WaitlistEntry): Promise<WaitlistEntry>;
  markConfirmed(id: string, confirmedAt: string): Promise<WaitlistEntry | null>;
}

export type ConfirmationIntent = {
  kind: "confirmation";
  toHash: string;
  createdAt: string;
};

export interface WaitlistMailer {
  /**
   * Queue a double-opt-in confirmation. Implementations must not send mail
   * in this draft — NoopWaitlistMailer records a hashed intent only.
   */
  enqueueConfirmation(input: { email: string; token: string }): Promise<void>;
  intents(): readonly ConfirmationIntent[];
}

export type WaitlistRateLimitResult =
  | { ok: true }
  | { ok: false; retryAfterSec: number };

export interface WaitlistRateLimiter {
  consume(key: string): WaitlistRateLimitResult;
}

export type WaitlistTokenGenerator = () => string;
export type WaitlistIdGenerator = () => string;
export type WaitlistClock = () => Date;
