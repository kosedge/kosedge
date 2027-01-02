/**
 * Server-side paid checkout switch. January is a free preview, so paid checkout
 * is off unless CHECKOUT_ENABLED is exactly "true". Read at request time.
 */
export const CHECKOUT_DISABLED_MESSAGE = "Paid checkout is not available.";

export function isCheckoutEnabled(): boolean {
  return process.env.CHECKOUT_ENABLED === "true";
}
