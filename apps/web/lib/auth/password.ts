import { compare, hash } from "bcryptjs";

/** bcrypt cost used for stored passwords and the dummy compare. */
export const BCRYPT_COST = 12;

/**
 * Valid bcrypt hash at BCRYPT_COST. Used only to equalize compare cost when
 * no user row exists. Never stored on a user. Password is not a real account.
 */
export const DUMMY_PASSWORD_HASH =
  "$2a$12$KL7NF5fBLiyIWM6qXvLteeg3dzPWFH/NTqAf69PVW9Sr.UJmTGL/6";

export async function hashPassword(plain: string): Promise<string> {
  return hash(plain, BCRYPT_COST);
}

export async function comparePassword(
  plain: string,
  storedHash: string,
): Promise<boolean> {
  return compare(plain, storedHash);
}

/**
 * Always runs one bcrypt compare at BCRYPT_COST. Unknown / password-less
 * users compare against DUMMY_PASSWORD_HASH and still fail closed.
 */
export async function comparePasswordOrDummy(
  plain: string,
  storedHash: string | null | undefined,
): Promise<boolean> {
  const used =
    storedHash && storedHash.length > 0 ? storedHash : DUMMY_PASSWORD_HASH;
  const isValid = await compare(plain, used);
  if (!storedHash) return false;
  return isValid;
}
