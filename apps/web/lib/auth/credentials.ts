import { compare } from "bcryptjs";
import { z } from "zod";
import { normalizeAccountEmail } from "@/lib/auth/account-tokens";
import { findUsersByEmailCaseFolded } from "@/lib/auth/email-case-fold";
import { DUMMY_PASSWORD_HASH } from "@/lib/auth/password";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export type AuthorizedUser = {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  role: import("#prisma").UserRole;
};

/**
 * Credentials authorize. Always bcrypt-compares (dummy hash when the user is
 * missing, ambiguous, or has no password) so unknown emails do not skip the
 * compare. Lookup is case-folded via lower(email) = lower($1).
 */
export async function authorizeCredentials(
  credentials: unknown,
): Promise<AuthorizedUser | null> {
  const parsed = credentialsSchema.safeParse(credentials);
  if (!parsed.success) {
    return null;
  }

  const email = normalizeAccountEmail(parsed.data.email);
  const { password } = parsed.data;

  const matches = await findUsersByEmailCaseFolded(email);
  const user = matches.length === 1 ? matches[0] : undefined;

  const hashToCompare = user?.password || DUMMY_PASSWORD_HASH;
  const isValid = await compare(password, hashToCompare);

  if (!user || !user.password || !isValid) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
    role: user.role,
  };
}
