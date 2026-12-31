import { NextResponse } from "next/server";

export const REGISTER_ACCEPTED_STATUS = 202;

export const REGISTER_ACCEPTED_BODY = {
  ok: true,
  message: "Check your email to continue.",
} as const;

/** Floor for enumeration-sensitive auth responses in non-test runtimes. */
export const AUTH_ENUMERATION_MIN_RESPONSE_MS = 250;

export function authEnumerationPadMs(): number {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
    return 0;
  }
  return AUTH_ENUMERATION_MIN_RESPONSE_MS;
}

export async function settleAuthEnumerationResponse<T>(
  startedAt: number,
  result: T,
  minMs = authEnumerationPadMs(),
): Promise<T> {
  const wait = minMs - (Date.now() - startedAt);
  if (wait > 0) {
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  return result;
}

export function enqueueAuthSideEffect(work: () => Promise<void>): void {
  void work().catch(() => {
    // Side effects must not change the HTTP result.
  });
}

export function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

export function registerAcceptedResponse(): NextResponse {
  return NextResponse.json(REGISTER_ACCEPTED_BODY, {
    status: REGISTER_ACCEPTED_STATUS,
  });
}
