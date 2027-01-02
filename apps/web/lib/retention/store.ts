import { resolveAccountDataBackend } from "@/lib/preferences/backend";
import { InMemoryRetentionStore } from "./memory-store";
import { prismaRetentionStore } from "./prisma-store";
import type { RetentionRepository } from "./repository";

/**
 * Retention store selection uses the same switch as preferences
 * (PREFERENCE_STORE=db|memory; default memory unless PREFERENCE_STORE=db is set explicitly).
 *
 * The in-memory bag is held on globalThis so Next.js RSC and route handlers
 * in the same process share one bag (same pattern as lib/db.ts). It is lost
 * on restart; the db store persists in the account DB.
 */
const globalForRetention = globalThis as unknown as {
  retentionStore?: RetentionRepository;
  retentionStoreOverride?: boolean;
};

function getOrCreate(): RetentionRepository {
  if (!globalForRetention.retentionStore) {
    globalForRetention.retentionStore = new InMemoryRetentionStore();
  }
  return globalForRetention.retentionStore;
}

export function getRetentionRepository(): RetentionRepository {
  if (
    globalForRetention.retentionStoreOverride &&
    globalForRetention.retentionStore
  ) {
    return globalForRetention.retentionStore;
  }
  if (resolveAccountDataBackend() === "db") {
    return prismaRetentionStore;
  }
  return getOrCreate();
}

/** Tests only — swap in a fresh memory bag between cases. */
export function resetRetentionRepository(
  next: RetentionRepository = new InMemoryRetentionStore(),
): RetentionRepository {
  globalForRetention.retentionStore = next;
  globalForRetention.retentionStoreOverride = true;
  return globalForRetention.retentionStore;
}

export function getWiredRetentionStoreImpl(): "memory" | "db" {
  return getRetentionRepository().impl;
}
