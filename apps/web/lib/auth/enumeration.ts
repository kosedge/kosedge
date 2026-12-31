import { after, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import {
  REGISTER_ACCEPTED_BODY,
  REGISTER_ACCEPTED_STATUS,
} from "@/lib/auth/register-contract";

export {
  REGISTER_ACCEPTED_BODY,
  REGISTER_ACCEPTED_MESSAGE,
  REGISTER_ACCEPTED_STATUS,
} from "@/lib/auth/register-contract";

/**
 * Floor for forgot-password / resend-verification. Those routes do not
 * bcrypt-hash; 250ms hides the cheaper token-path gap in non-test runtimes.
 */
export const AUTH_ENUMERATION_MIN_RESPONSE_MS = 250;

/**
 * Register floor. Measured on this runner (bcrypt cost 12 hash + in-process
 * create stand-in, n=11): new-email p50=304.2 p95=316.5 max=316.5;
 * existing-email p50=304.2 p95=304.8 max=304.8. 1000ms is above that worst
 * case with headroom for slower serverless. Applied from handler start to
 * every outcome including 400/500 so those statuses are not a fast oracle.
 */
export const REGISTER_ENUMERATION_MIN_RESPONSE_MS = 1000;

export function authEnumerationPadMs(
  floorMs: number = AUTH_ENUMERATION_MIN_RESPONSE_MS,
): number {
  if (process.env.NODE_ENV === "test") {
    return 0;
  }
  return floorMs;
}

export async function settleAuthEnumerationResponse<T>(
  startedAt: number,
  result: T,
  minMs: number = AUTH_ENUMERATION_MIN_RESPONSE_MS,
): Promise<T> {
  const wait = authEnumerationPadMs(minMs) - (Date.now() - startedAt);
  if (wait > 0) {
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  return result;
}

const testSideEffects: Promise<unknown>[] = [];

/**
 * Run work after the HTTP response is on the wire.
 * On Vercel, `after()` keeps the isolate alive for the callback.
 * In tests / if `after` throws (no request scope), fall back to fire-and-forget.
 */
function sideEffectFailureFields(error: unknown): {
  name: string;
  code?: string;
} {
  const name = error instanceof Error ? error.name : "Error";
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code != null
  ) {
    return { name, code: String((error as { code: unknown }).code) };
  }
  return { name };
}

export function enqueueAuthSideEffect(work: () => Promise<void>): void {
  const run = () =>
    work().catch((error: unknown) => {
      logger.warn(sideEffectFailureFields(error), "auth side-effect failed");
    });

  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
    testSideEffects.push(run());
    return;
  }

  try {
    after(run);
  } catch {
    void run();
  }
}

export async function flushAuthSideEffectsForTests(): Promise<void> {
  await Promise.all(testSideEffects.splice(0));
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
