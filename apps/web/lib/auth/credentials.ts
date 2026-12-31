import { compare } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { normalizeAccountEmail } from "@/lib/auth/account-tokens";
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
 * missing or has no password) so unknown emails do not skip the compare.
 * Lookup is case-insensitive so legacy mixed-case rows still match.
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

  const user = await prisma.user.findFirst({
    where: {
      email: { equals: email, mode: "insensitive" },
    },
  });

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
