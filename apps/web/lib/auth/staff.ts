import "server-only";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { UserRole } from "#prisma";

export type StaffAccessState = "unauthenticated" | "forbidden" | "authorized";

/**
 * Staff for /internal/ops is ADMIN only.
 *
 * PRO is a paid customer role, not staff. OPEN_ACCESS_PREVIEW must never
 * open this surface (that flag is for Pro desks). Fail-closed on errors.
 */
export function isStaffRole(role: unknown): boolean {
  return role === UserRole.ADMIN;
}

export async function getStaffAccessState(): Promise<StaffAccessState> {
  try {
    const session = await auth();
    if (!session?.user?.id) return "unauthenticated";

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    });

    if (!user) return "forbidden";
    return isStaffRole(user.role) ? "authorized" : "forbidden";
  } catch {
    return "forbidden";
  }
}
