import "server-only";
import { prisma } from "@/lib/db";
import { findUsersByEmailCaseFolded } from "@/lib/auth/email-case-fold";
import { hashPassword } from "@/lib/auth/password";
import {
  ACCOUNT_TOKEN_PURPOSE,
  type AccountTokenPurpose,
  type StoredAccountToken,
} from "@/lib/auth/account-tokens";

export type AccountUserRecord = {
  id: string;
  email: string;
  emailVerified: Date | null;
};

export type AccountDataRequestRecord = {
  id: string;
  userId: string;
  type: "EXPORT" | "DELETE";
  status: "RECEIVED" | "PROCESSING" | "COMPLETED" | "REJECTED";
  createdAt: Date;
};

export interface AccountLifecycleStore {
  findUserByEmail(email: string): Promise<AccountUserRecord | null>;
  findUserById(id: string): Promise<AccountUserRecord | null>;
  insertToken(
    token: Omit<StoredAccountToken, "createdAt"> & { createdAt?: Date },
  ): Promise<StoredAccountToken>;
  findByHash(
    purpose: AccountTokenPurpose,
    tokenHash: string,
  ): Promise<StoredAccountToken | null>;
  markUsedIfFresh(id: string, usedAt: Date): Promise<boolean>;
  invalidateUnused(email: string, purpose: AccountTokenPurpose): Promise<void>;
  updatePassword(userId: string, passwordHash: string): Promise<void>;
  setEmailVerified(userId: string, at: Date): Promise<void>;
  createDataRequest(input: {
    userId: string;
    type: "EXPORT" | "DELETE";
  }): Promise<AccountDataRequestRecord>;
  listDataRequests(userId: string): Promise<AccountDataRequestRecord[]>;
}

export interface AccountIssueRateLimiter {
  take(key: string, limit: number, windowMs: number): boolean;
}

export function createMemoryIssueRateLimiter(): AccountIssueRateLimiter {
  const hits = new Map<string, number[]>();
  return {
    take(key: string, limit: number, windowMs: number): boolean {
      const now = Date.now();
      const prior = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (prior.length >= limit) {
        hits.set(key, prior);
        return false;
      }
      prior.push(now);
      hits.set(key, prior);
      return true;
    },
  };
}

function mapToken(row: {
  id: string;
  purpose: string;
  email: string;
  userId: string | null;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}): StoredAccountToken {
  return {
    id: row.id,
    purpose: row.purpose as AccountTokenPurpose,
    email: row.email,
    userId: row.userId,
    tokenHash: row.tokenHash,
    expiresAt: row.expiresAt,
    usedAt: row.usedAt,
    createdAt: row.createdAt,
  };
}

export function createPrismaAccountLifecycleStore(): AccountLifecycleStore {
  return {
    async findUserByEmail(email) {
      const matches = await findUsersByEmailCaseFolded(email);
      if (matches.length !== 1) return null;
      const user = matches[0];
      if (!user) return null;
      return {
        id: user.id,
        email: user.email,
        emailVerified: user.emailVerified,
      };
    },
    async findUserById(id) {
      const user = await prisma.user.findUnique({
        where: { id },
        select: { id: true, email: true, emailVerified: true },
      });
      return user;
    },
    async insertToken(token) {
      const created = await prisma.accountLifecycleToken.create({
        data: {
          id: token.id,
          purpose: token.purpose,
          email: token.email,
          userId: token.userId,
          tokenHash: token.tokenHash,
          expiresAt: token.expiresAt,
          usedAt: token.usedAt,
        },
      });
      return mapToken(created);
    },
    async findByHash(purpose, tokenHash) {
      const row = await prisma.accountLifecycleToken.findUnique({
        where: { tokenHash },
      });
      if (!row || row.purpose !== purpose) return null;
      return mapToken(row);
    },
    async markUsedIfFresh(id, usedAt) {
      const result = await prisma.accountLifecycleToken.updateMany({
        where: {
          id,
          usedAt: null,
          expiresAt: { gt: usedAt },
        },
        data: { usedAt },
      });
      return result.count === 1;
    },
    async invalidateUnused(email, purpose) {
      await prisma.accountLifecycleToken.updateMany({
        where: { email, purpose, usedAt: null },
        data: { usedAt: new Date(0) },
      });
    },
    async updatePassword(userId, passwordHash) {
      await prisma.user.update({
        where: { id: userId },
        data: { password: passwordHash },
      });
    },
    async setEmailVerified(userId, at) {
      await prisma.user.update({
        where: { id: userId },
        data: { emailVerified: at },
      });
    },
    async createDataRequest(input) {
      return prisma.accountDataRequest.create({
        data: {
          userId: input.userId,
          type: input.type,
          status: "RECEIVED",
        },
        select: {
          id: true,
          userId: true,
          type: true,
          status: true,
          createdAt: true,
        },
      });
    },
    async listDataRequests(userId) {
      return prisma.accountDataRequest.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          userId: true,
          type: true,
          status: true,
          createdAt: true,
        },
      });
    },
  };
}

export type MemoryAccountUser = AccountUserRecord & { password?: string };

export class MemoryAccountLifecycleStore implements AccountLifecycleStore {
  readonly users = new Map<string, MemoryAccountUser>();
  readonly tokens = new Map<string, StoredAccountToken>();
  readonly dataRequests: AccountDataRequestRecord[] = [];

  seedUser(user: MemoryAccountUser): void {
    this.users.set(user.email, { ...user });
  }

  async findUserByEmail(email: string): Promise<AccountUserRecord | null> {
    const needle = email.toLowerCase();
    const matches = [...this.users.values()].filter(
      (user) => user.email.toLowerCase() === needle,
    );
    if (matches.length !== 1) return null;
    const user = matches[0];
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerified,
    };
  }

  async findUserById(id: string): Promise<AccountUserRecord | null> {
    const user = [...this.users.values()].find((u) => u.id === id);
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerified,
    };
  }

  async insertToken(
    token: Omit<StoredAccountToken, "createdAt"> & { createdAt?: Date },
  ): Promise<StoredAccountToken> {
    const stored: StoredAccountToken = {
      ...token,
      createdAt: token.createdAt ?? new Date(),
    };
    this.tokens.set(stored.id, stored);
    return stored;
  }

  async findByHash(
    purpose: AccountTokenPurpose,
    tokenHash: string,
  ): Promise<StoredAccountToken | null> {
    for (const row of this.tokens.values()) {
      if (row.tokenHash === tokenHash && row.purpose === purpose) return row;
    }
    return null;
  }

  async markUsedIfFresh(id: string, usedAt: Date): Promise<boolean> {
    const row = this.tokens.get(id);
    if (!row || row.usedAt || row.expiresAt.getTime() <= usedAt.getTime()) {
      return false;
    }
    this.tokens.set(id, { ...row, usedAt });
    return true;
  }

  async invalidateUnused(
    email: string,
    purpose: AccountTokenPurpose,
  ): Promise<void> {
    for (const [id, row] of this.tokens) {
      if (row.email === email && row.purpose === purpose && !row.usedAt) {
        this.tokens.set(id, { ...row, usedAt: new Date(0) });
      }
    }
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    for (const [email, user] of this.users) {
      if (user.id === userId) {
        this.users.set(email, { ...user, password: passwordHash });
      }
    }
  }

  async setEmailVerified(userId: string, at: Date): Promise<void> {
    for (const [email, user] of this.users) {
      if (user.id === userId) {
        this.users.set(email, { ...user, emailVerified: at });
      }
    }
  }

  async createDataRequest(input: {
    userId: string;
    type: "EXPORT" | "DELETE";
  }): Promise<AccountDataRequestRecord> {
    const record: AccountDataRequestRecord = {
      id: `req-${this.dataRequests.length + 1}`,
      userId: input.userId,
      type: input.type,
      status: "RECEIVED",
      createdAt: new Date(),
    };
    this.dataRequests.push(record);
    return record;
  }

  async listDataRequests(userId: string): Promise<AccountDataRequestRecord[]> {
    return this.dataRequests.filter((r) => r.userId === userId);
  }
}

export async function hashPasswordForAccount(
  password: string,
): Promise<string> {
  return hashPassword(password);
}

export { ACCOUNT_TOKEN_PURPOSE };
