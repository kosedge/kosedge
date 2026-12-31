import { InMemoryRetentionStore } from "./memory-store";
import type { RetentionRepository } from "./repository";

/**
 * The only wired store. A Prisma adapter is intentionally absent so this
 * draft cannot write production rows even if DATABASE_URL is set.
 *
 * Held on globalThis so Next.js RSC and route handlers in the same process
 * share one bag (same pattern as lib/db.ts).
 */
const globalForRetention = globalThis as unknown as {
  retentionStore?: RetentionRepository;
};

function getOrCreate(): RetentionRepository {
  if (!globalForRetention.retentionStore) {
    globalForRetention.retentionStore = new InMemoryRetentionStore();
  }
  return globalForRetention.retentionStore;
}

export function getRetentionRepository(): RetentionRepository {
  return getOrCreate();
}

/** Tests only — swap in a fresh memory bag between cases. */
export function resetRetentionRepository(
  next: RetentionRepository = new InMemoryRetentionStore(),
): RetentionRepository {
  globalForRetention.retentionStore = next;
  return globalForRetention.retentionStore;
}

export function getWiredRetentionStoreImpl(): "memory" {
  return getRetentionRepository().impl;
}
