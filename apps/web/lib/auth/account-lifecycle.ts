import "server-only";
import { randomUUID } from "node:crypto";
import {
  ACCOUNT_TOKEN_PURPOSE,
  ENUMERATION_SAFE_MESSAGE,
  ISSUE_RATE_LIMIT_PER_EMAIL,
  ISSUE_RATE_LIMIT_PER_IP,
  ISSUE_RATE_WINDOW_MS,
  accountTokenConsumeBlockReason,
  generateRawAccountToken,
  hashAccountToken,
  normalizeAccountEmail,
  ttlMsForPurpose,
  type AccountTokenPurpose,
} from "@/lib/auth/account-tokens";
import {
  createMemoryIssueRateLimiter,
  createPrismaAccountLifecycleStore,
  hashPasswordForAccount,
  type AccountIssueRateLimiter,
  type AccountLifecycleStore,
} from "@/lib/auth/account-lifecycle-store";
import { enqueueAuthSideEffect } from "@/lib/auth/enumeration";
import {
  getMailSender,
  type MailMessage,
  type MailSender,
} from "@/lib/auth/mail-sender";

export type LifecycleJsonResult = {
  status: number;
  message: string;
};

export type AccountLifecycleDeps = {
  store: AccountLifecycleStore;
  mailer: MailSender;
  rateLimiter: AccountIssueRateLimiter;
  now?: () => Date;
  publicOrigin?: string;
};

function originFromEnv(): string {
  const authUrl = process.env.AUTH_URL?.trim();
  if (authUrl) return authUrl.replace(/\/$/, "");
  const siteUrl = process.env.SITE_URL?.trim();
  if (siteUrl) return siteUrl.replace(/\/$/, "");
  return "";
}

function issueRateKeys(
  purpose: AccountTokenPurpose,
  email: string,
  ip: string,
): { emailKey: string; ipKey: string } {
  return {
    emailKey: `issue:${purpose}:${email}`,
    ipKey: `issue-ip:${ip}`,
  };
}

export class AccountLifecycle {
  constructor(private readonly deps: AccountLifecycleDeps) {}

  private now(): Date {
    return this.deps.now ? this.deps.now() : new Date();
  }

  private origin(): string {
    return this.deps.publicOrigin ?? originFromEnv();
  }

  private takeIssueSlots(
    purpose: AccountTokenPurpose,
    email: string,
    ip: string,
  ): boolean {
    const { emailKey, ipKey } = issueRateKeys(purpose, email, ip);
    const emailOk = this.deps.rateLimiter.take(
      emailKey,
      ISSUE_RATE_LIMIT_PER_EMAIL,
      ISSUE_RATE_WINDOW_MS,
    );
    const ipOk = this.deps.rateLimiter.take(
      ipKey,
      ISSUE_RATE_LIMIT_PER_IP,
      ISSUE_RATE_WINDOW_MS,
    );
    return emailOk && ipOk;
  }

  private linkFor(path: string, rawToken: string): string {
    const origin = this.origin();
    const suffix = `${path}?token=${encodeURIComponent(rawToken)}`;
    return origin ? `${origin}${suffix}` : suffix;
  }

  private enqueueMail(message: MailMessage): void {
    enqueueAuthSideEffect(() => this.deps.mailer.send(message));
  }

  async requestPasswordReset(input: {
    email: string;
    ip: string;
  }): Promise<LifecycleJsonResult> {
    const email = normalizeAccountEmail(input.email);
    if (
      !this.takeIssueSlots(
        ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET,
        email,
        input.ip,
      )
    ) {
      return { status: 429, message: ENUMERATION_SAFE_MESSAGE.tooManyRequests };
    }

    const raw = generateRawAccountToken();
    const tokenHash = hashAccountToken(raw);
    const user = await this.deps.store.findUserByEmail(email);

    if (user) {
      await this.deps.store.invalidateUnused(
        email,
        ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET,
      );
      const now = this.now();
      await this.deps.store.insertToken({
        id: randomUUID(),
        purpose: ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET,
        email,
        userId: user.id,
        tokenHash,
        expiresAt: new Date(
          now.getTime() + ttlMsForPurpose(ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET),
        ),
        usedAt: null,
      });
      this.enqueueMail({
        to: email,
        subject: "Reset your Kos Edge password",
        text: `Use this link to reset your password:\n${this.linkFor("/auth/reset-password", raw)}\nThis link expires in 1 hour and can be used once.`,
      });
    }

    return {
      status: 200,
      message: ENUMERATION_SAFE_MESSAGE.passwordResetRequest,
    };
  }

  async requestEmailVerification(input: {
    email: string;
    ip: string;
  }): Promise<LifecycleJsonResult> {
    const email = normalizeAccountEmail(input.email);
    if (
      !this.takeIssueSlots(
        ACCOUNT_TOKEN_PURPOSE.EMAIL_VERIFICATION,
        email,
        input.ip,
      )
    ) {
      return { status: 429, message: ENUMERATION_SAFE_MESSAGE.tooManyRequests };
    }

    const raw = generateRawAccountToken();
    const tokenHash = hashAccountToken(raw);
    const user = await this.deps.store.findUserByEmail(email);

    if (user) {
      await this.deps.store.invalidateUnused(
        email,
        ACCOUNT_TOKEN_PURPOSE.EMAIL_VERIFICATION,
      );
      const now = this.now();
      await this.deps.store.insertToken({
        id: randomUUID(),
        purpose: ACCOUNT_TOKEN_PURPOSE.EMAIL_VERIFICATION,
        email,
        userId: user.id,
        tokenHash,
        expiresAt: new Date(
          now.getTime() +
            ttlMsForPurpose(ACCOUNT_TOKEN_PURPOSE.EMAIL_VERIFICATION),
        ),
        usedAt: null,
      });
      this.enqueueMail({
        to: email,
        subject: "Verify your Kos Edge email",
        text: `Verify your email:\n${this.linkFor("/auth/verify-email", raw)}\nThis link expires in 24 hours and can be used once.`,
      });
    }

    return {
      status: 200,
      message: ENUMERATION_SAFE_MESSAGE.emailVerificationRequest,
    };
  }

  async consumePasswordReset(input: {
    token: string;
    password: string;
  }): Promise<LifecycleJsonResult> {
    const tokenHash = hashAccountToken(input.token);
    const now = this.now();
    const stored = await this.deps.store.findByHash(
      ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET,
      tokenHash,
    );
    if (
      accountTokenConsumeBlockReason(
        stored,
        now,
        ACCOUNT_TOKEN_PURPOSE.PASSWORD_RESET,
      )
    ) {
      return { status: 400, message: ENUMERATION_SAFE_MESSAGE.tokenInvalid };
    }

    const marked = await this.deps.store.markUsedIfFresh(stored!.id, now);
    if (!marked || !stored!.userId) {
      return { status: 400, message: ENUMERATION_SAFE_MESSAGE.tokenInvalid };
    }

    const passwordHash = await hashPasswordForAccount(input.password);
    await this.deps.store.updatePassword(stored!.userId, passwordHash);
    return {
      status: 200,
      message: ENUMERATION_SAFE_MESSAGE.passwordResetSuccess,
    };
  }

  async consumeEmailVerification(input: {
    token: string;
  }): Promise<LifecycleJsonResult> {
    const tokenHash = hashAccountToken(input.token);
    const now = this.now();
    const stored = await this.deps.store.findByHash(
      ACCOUNT_TOKEN_PURPOSE.EMAIL_VERIFICATION,
      tokenHash,
    );
    if (
      accountTokenConsumeBlockReason(
        stored,
        now,
        ACCOUNT_TOKEN_PURPOSE.EMAIL_VERIFICATION,
      )
    ) {
      return { status: 400, message: ENUMERATION_SAFE_MESSAGE.tokenInvalid };
    }

    const marked = await this.deps.store.markUsedIfFresh(stored!.id, now);
    if (!marked || !stored!.userId) {
      return { status: 400, message: ENUMERATION_SAFE_MESSAGE.tokenInvalid };
    }

    await this.deps.store.setEmailVerified(stored!.userId, now);
    return { status: 200, message: ENUMERATION_SAFE_MESSAGE.emailVerified };
  }

  async createDataRequest(input: {
    userId: string;
    type: "EXPORT" | "DELETE";
  }) {
    return this.deps.store.createDataRequest(input);
  }

  async listDataRequests(userId: string) {
    return this.deps.store.listDataRequests(userId);
  }
}

let singleton: AccountLifecycle | null = null;

export function createAccountLifecycle(
  deps: AccountLifecycleDeps,
): AccountLifecycle {
  return new AccountLifecycle(deps);
}

export function getAccountLifecycle(): AccountLifecycle {
  if (!singleton) {
    singleton = createAccountLifecycle({
      store: createPrismaAccountLifecycleStore(),
      mailer: getMailSender(),
      rateLimiter: createMemoryIssueRateLimiter(),
    });
  }
  return singleton;
}

export function resetAccountLifecycleForTests(): void {
  singleton = null;
}

export function setAccountLifecycleForTests(instance: AccountLifecycle): void {
  singleton = instance;
}

export async function requestPasswordReset(input: {
  email: string;
  ip: string;
}): Promise<LifecycleJsonResult> {
  return getAccountLifecycle().requestPasswordReset(input);
}

export async function requestEmailVerification(input: {
  email: string;
  ip: string;
}): Promise<LifecycleJsonResult> {
  return getAccountLifecycle().requestEmailVerification(input);
}

export async function consumePasswordReset(input: {
  token: string;
  password: string;
}): Promise<LifecycleJsonResult> {
  return getAccountLifecycle().consumePasswordReset(input);
}

export async function consumeEmailVerification(input: {
  token: string;
}): Promise<LifecycleJsonResult> {
  return getAccountLifecycle().consumeEmailVerification(input);
}
