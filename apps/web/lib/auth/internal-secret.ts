import "server-only";
import { NextResponse } from "next/server";
import { getProAccessState } from "@/lib/auth/pro";
import { PAGE_DATA_NO_STORE } from "@/lib/page-data-cache";
import { secretsEqual } from "@/lib/auth/secret-compare";
import { configuredInternalApiSecret } from "@/lib/auth/internal-secret-env";

export {
  configuredInternalApiSecret,
  outboundInternalSecretHeaders,
} from "@/lib/auth/internal-secret-env";
export type { OutboundInternalSecretHeaders } from "@/lib/auth/internal-secret-env";

export type InternalSecretResult =
  | { ok: true }
  | { ok: false; status: 401 | 503; error: string };

const NO_STORE = { "Cache-Control": PAGE_DATA_NO_STORE } as const;

/** Fail-closed INTERNAL_API_SECRET check (x-kosedge-secret). */
export function verifyInternalApiSecret(req: Request): InternalSecretResult {
  const expected = configuredInternalApiSecret();
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error: "INTERNAL_API_SECRET not configured",
    };
  }
  const got = (req.headers.get("x-kosedge-secret") || "").trim();
  if (!got || !secretsEqual(got, expected)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true };
}

export function internalSecretErrorResponse(
  result: Extract<InternalSecretResult, { ok: false }>,
  extra?: { requestId?: string },
): NextResponse {
  const headers: Record<string, string> = { ...NO_STORE };
  if (extra?.requestId) headers["x-request-id"] = extra.requestId;
  return NextResponse.json(
    {
      error: result.error,
      ...(extra?.requestId ? { requestId: extra.requestId } : {}),
    },
    { status: result.status, headers },
  );
}

/**
 * Gate B assemble / internal web APIs: Pro session OR valid internal secret.
 * Unset INTERNAL_API_SECRET + unauthenticated → 503 (never fall open).
 */
export async function gateEntitledOrInternalSecret(
  req: Request,
): Promise<NextResponse | null> {
  const access = await getProAccessState();
  if (access === "authorized") return null;
  const secret = verifyInternalApiSecret(req);
  if (secret.ok) return null;
  return internalSecretErrorResponse(secret);
}

/** Staff-only routes (/today): internal secret required. No Pro bypass. */
export function gateInternalSecret(req: Request): NextResponse | null {
  const secret = verifyInternalApiSecret(req);
  if (secret.ok) return null;
  return internalSecretErrorResponse(secret);
}
