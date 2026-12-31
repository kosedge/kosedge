import type { WaitlistEntry, WaitlistStore } from "./types";

/**
 * In-memory mock store. Process-local, lost on restart, never a production DB.
 * Swap this implementation behind WaitlistStore when a durable backend is approved.
 */
export class MemoryWaitlistStore implements WaitlistStore {
  private readonly byId = new Map<string, WaitlistEntry>();
  private readonly emailIndex = new Map<string, string>();
  private readonly tokenIndex = new Map<string, string>();

  async findByEmail(email: string): Promise<WaitlistEntry | null> {
    const id = this.emailIndex.get(email.trim().toLowerCase());
    if (!id) return null;
    return this.clone(this.byId.get(id) ?? null);
  }

  async findByTokenHash(tokenHash: string): Promise<WaitlistEntry | null> {
    const id = this.tokenIndex.get(tokenHash);
    if (!id) return null;
    return this.clone(this.byId.get(id) ?? null);
  }

  async insert(entry: WaitlistEntry): Promise<WaitlistEntry> {
    const email = entry.email.trim().toLowerCase();
    const record: WaitlistEntry = {
      ...entry,
      email,
      name: entry.name ?? null,
    };
    this.byId.set(record.id, record);
    this.emailIndex.set(email, record.id);
    this.tokenIndex.set(record.confirmationTokenHash, record.id);
    return this.clone(record)!;
  }

  async markConfirmed(
    id: string,
    confirmedAt: string,
  ): Promise<WaitlistEntry | null> {
    const existing = this.byId.get(id);
    if (!existing) return null;
    const next: WaitlistEntry = {
      ...existing,
      status: "confirmed",
      confirmedAt,
    };
    this.byId.set(id, next);
    return this.clone(next);
  }

  size(): number {
    return this.byId.size;
  }

  clear(): void {
    this.byId.clear();
    this.emailIndex.clear();
    this.tokenIndex.clear();
  }

  private clone(entry: WaitlistEntry | null): WaitlistEntry | null {
    return entry ? { ...entry } : null;
  }
}

let defaultStore: MemoryWaitlistStore | null = null;

export function getWaitlistStore(): MemoryWaitlistStore {
  if (!defaultStore) defaultStore = new MemoryWaitlistStore();
  return defaultStore;
}

/** Test helper. Production code should not call this. */
export function resetWaitlistStore(): void {
  defaultStore?.clear();
  defaultStore = new MemoryWaitlistStore();
}
