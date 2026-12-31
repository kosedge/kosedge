/** Public register-accepted contract. Safe for client and server imports. */

export const REGISTER_ACCEPTED_STATUS = 202;

export const REGISTER_ACCEPTED_MESSAGE =
  "Thanks. Continue to sign in with your email and password.";

export const REGISTER_ACCEPTED_BODY = {
  ok: true,
  message: REGISTER_ACCEPTED_MESSAGE,
} as const;
