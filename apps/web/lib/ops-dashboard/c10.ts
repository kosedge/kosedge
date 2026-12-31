/**
 * C10 containment flag for the staff ops dashboard.
 *
 * Fail-closed: containment HOLDS unless C10_CONTAINMENT_HOLDS is exactly
 * "false" (trim, case-insensitive). Unset, empty, garbage, and "true"
 * all mean the Railway model-service / worker / beat / Postgres / Redis
 * stack is expected offline and must never display as a pass.
 *
 * Owner CLEAR of C10 is a separate production decision. This flag only
 * changes dashboard classification; it does not start Railway.
 */
export function isC10ContainmentActive(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const raw = env.C10_CONTAINMENT_HOLDS;
  if (typeof raw !== "string") return true;
  return raw.trim().toLowerCase() !== "false";
}
