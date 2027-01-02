import { prisma } from "@/lib/db";
import { logWarn } from "@/lib/logger";

export type CaseFoldedUserRow = {
  id: string;
  email: string;
  password: string | null;
  name: string | null;
  image: string | null;
  role: import("#prisma").UserRole;
  emailVerified: Date | null;
};

/**
 * Case-folded email lookup without Prisma `mode: "insensitive"` (ILIKE).
 * Parameterized tagged template: `lower(email) = lower($1)`. `_` and `%`
 * are literals, not LIKE wildcards.
 */
export async function findUsersByEmailCaseFolded(
  email: string,
): Promise<CaseFoldedUserRow[]> {
  const rows = await prisma.$queryRaw<CaseFoldedUserRow[]>`
    SELECT id, email, password, name, image, role, "emailVerified"
    FROM "User"
    WHERE lower(email) = lower(${email})
  `;
  if (rows.length >= 2) {
    logWarn("auth email case-fold ambiguous", { count: rows.length });
  }
  return rows;
}
