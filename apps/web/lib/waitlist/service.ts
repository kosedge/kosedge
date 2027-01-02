import {
  WAITLIST_GENERIC_CONFIRM_MESSAGE,
  WAITLIST_GENERIC_JOIN_MESSAGE,
} from "./privacy";
import { getWaitlistMailer } from "./mailer";
import { getWaitlistStore } from "./store";
import {
  generateWaitlistId,
  generateWaitlistToken,
  hashWaitlistToken,
} from "./tokens";
import type {
  WaitlistClock,
  WaitlistConfirmResult,
  WaitlistEntry,
  WaitlistIdGenerator,
  WaitlistJoinResult,
  WaitlistMailer,
  WaitlistStore,
  WaitlistTokenGenerator,
} from "./types";
import { isHoneypotFilled, type ParsedWaitlistJoin } from "./validation";

export type WaitlistServiceDeps = {
  store?: WaitlistStore;
  mailer?: WaitlistMailer;
  tokenGenerator?: WaitlistTokenGenerator;
  idGenerator?: WaitlistIdGenerator;
  now?: WaitlistClock;
};

function depsWithDefaults(deps: WaitlistServiceDeps = {}) {
  return {
    store: deps.store ?? getWaitlistStore(),
    mailer: deps.mailer ?? getWaitlistMailer(),
    tokenGenerator: deps.tokenGenerator ?? generateWaitlistToken,
    idGenerator: deps.idGenerator ?? generateWaitlistId,
    now: deps.now ?? (() => new Date()),
  };
}

function genericJoin(): WaitlistJoinResult {
  return { ok: true, message: WAITLIST_GENERIC_JOIN_MESSAGE };
}

export async function joinWaitlist(
  input: ParsedWaitlistJoin,
  deps: WaitlistServiceDeps = {},
): Promise<WaitlistJoinResult> {
  const resolved = depsWithDefaults(deps);

  if (isHoneypotFilled(input)) {
    return genericJoin();
  }

  const existing = await resolved.store.findByEmail(input.email);
  if (existing) {
    return genericJoin();
  }

  const token = resolved.tokenGenerator();
  const createdAt = resolved.now().toISOString();
  const entry: WaitlistEntry = {
    id: resolved.idGenerator(),
    email: input.email,
    name: input.name?.trim() ? input.name.trim() : null,
    foundingMemberInterest: Boolean(input.foundingMemberInterest),
    status: "pending",
    consentAt: createdAt,
    confirmationTokenHash: hashWaitlistToken(token),
    createdAt,
    confirmedAt: null,
    source: input.source?.trim() ? input.source.trim() : null,
  };

  await resolved.store.insert(entry);
  await resolved.mailer.enqueueConfirmation({
    email: entry.email,
    token,
  });

  return genericJoin();
}

export async function confirmWaitlist(
  token: string,
  deps: WaitlistServiceDeps = {},
): Promise<WaitlistConfirmResult> {
  const resolved = depsWithDefaults(deps);
  const entry = await resolved.store.findByTokenHash(hashWaitlistToken(token));
  if (!entry) {
    return {
      ok: false,
      code: "INVALID_TOKEN",
      message: "Invalid or expired confirmation.",
    };
  }

  if (entry.status === "confirmed") {
    return { ok: true, message: WAITLIST_GENERIC_CONFIRM_MESSAGE };
  }

  await resolved.store.markConfirmed(entry.id, resolved.now().toISOString());
  return { ok: true, message: WAITLIST_GENERIC_CONFIRM_MESSAGE };
}
