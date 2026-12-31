/**
 * PII denylist for the #13 funnel measurement contract.
 * Events must never include these keys or email/phone-shaped values.
 *
 * @see docs/product/MEASUREMENT_CONTRACT_20261231.md
 */

export const PII_PARAM_KEYS = [
  "email",
  "e_mail",
  "user_email",
  "customer_email",
  "name",
  "first_name",
  "last_name",
  "full_name",
  "display_name",
  "username",
  "phone",
  "phone_number",
  "address",
  "ip",
  "ip_address",
  "user_id",
  "uid",
  "customer_id",
  "stripe_customer_id",
  "stripe_email",
  "ssn",
  "password",
  "card",
  "pan",
] as const;

export type PiiParamKey = (typeof PII_PARAM_KEYS)[number];

const PII_KEY_SET = new Set<string>(PII_PARAM_KEYS);

/** Loose email shape — used to reject values, not to collect them. */
const EMAIL_VALUE_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;

export function isPiiParamKey(key: string): boolean {
  return PII_KEY_SET.has(key.trim().toLowerCase());
}

export function valueLooksLikePii(value: unknown): boolean {
  if (typeof value !== "string") return false;
  return EMAIL_VALUE_RE.test(value);
}

export function assertNoPiiFields(
  params: Record<string, unknown>,
): { ok: true } | { ok: false; reason: string } {
  for (const key of Object.keys(params)) {
    if (isPiiParamKey(key)) {
      return { ok: false, reason: `pii_key:${key}` };
    }
    if (valueLooksLikePii(params[key])) {
      return { ok: false, reason: `pii_value:${key}` };
    }
  }
  return { ok: true };
}
