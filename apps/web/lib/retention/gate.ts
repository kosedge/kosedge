import { auth } from "@/lib/auth";
import { getProAccessState, isOpenAccessPreviewEnabled } from "@/lib/auth/pro";

export const RETENTION_OPEN_ACCESS_USER_ID = "retention-open-access-preview";

export type RetentionGate =
  | { ok: true; userId: string }
  | { ok: false; status: 401 | 403; error: string };

/**
 * Retention APIs sit behind the paid Pro gate.
 * Open-access preview (server OPEN_ACCESS_PREVIEW=true only) may share one
 * in-memory DEV user so the desk is clickable without a session.
 */
export async function requireRetentionUser(): Promise<RetentionGate> {
  const access = await getProAccessState();
  if (access === "unauthenticated") {
    return {
      ok: false,
      status: 401,
      error: "Sign in to use watchlists and alerts.",
    };
  }
  if (access !== "authorized") {
    return {
      ok: false,
      status: 403,
      error: "Pro subscription required for retention tools.",
    };
  }

  const session = await auth();
  const userId = session?.user?.id;
  if (userId) return { ok: true, userId };

  if (isOpenAccessPreviewEnabled()) {
    return { ok: true, userId: RETENTION_OPEN_ACCESS_USER_ID };
  }

  return {
    ok: false,
    status: 401,
    error: "Sign in to use watchlists and alerts.",
  };
}
