/**
 * Billing logs must never include PII (email, name, phone, card, address).
 * Whitelist-only context — event ids and types are fine; user emails are not.
 */

export type BillingLogContext = {
  eventId?: string;
  type?: string;
  result?: string;
  code?: string;
  livemode?: boolean;
};

export function billingLogContext(
  fields: BillingLogContext,
): BillingLogContext {
  const out: BillingLogContext = {};
  if (fields.eventId) out.eventId = fields.eventId;
  if (fields.type) out.type = fields.type;
  if (fields.result) out.result = fields.result;
  if (fields.code) out.code = fields.code;
  if (typeof fields.livemode === "boolean") out.livemode = fields.livemode;
  return out;
}

export function logPayloadContainsEmail(value: unknown): boolean {
  try {
    return /\S+@\S+\.\S+/.test(JSON.stringify(value));
  } catch {
    return false;
  }
}
