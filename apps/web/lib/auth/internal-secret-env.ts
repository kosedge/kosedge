import "server-only";

/**
 * C10 outbound helper — env NAME INTERNAL_API_SECRET, header x-kosedge-secret.
 * No NextAuth / Pro imports: model-service callers must not pull in the
 * inbound gate graph.
 */

export type OutboundInternalSecretHeaders =
  | { ok: true; headers: { "x-kosedge-secret": string } }
  | { ok: false; error: string };

/** Live env read — fail-closed if unset after boot; vitest can stub per test. */
export function configuredInternalApiSecret(): string {
  return (process.env.INTERNAL_API_SECRET || "").trim();
}

/**
 * Outbound model-service header (C10). Same env name as the guard.
 * Fail closed when unset/empty. Never returns an empty x-kosedge-secret.
 */
export function outboundInternalSecretHeaders(): OutboundInternalSecretHeaders {
  const secret = configuredInternalApiSecret();
  if (!secret) {
    return { ok: false, error: "INTERNAL_API_SECRET not configured" };
  }
  return { ok: true, headers: { "x-kosedge-secret": secret } };
}
