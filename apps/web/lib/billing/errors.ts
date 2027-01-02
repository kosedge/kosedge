export class BillingConfigError extends Error {
  readonly code = "BILLING_NOT_CONFIGURED";

  constructor(message = "Billing is not configured") {
    super(message);
    this.name = "BillingConfigError";
  }
}

export class BillingAuthError extends Error {
  readonly code = "UNAUTHENTICATED";

  constructor(message = "Sign in required") {
    super(message);
    this.name = "BillingAuthError";
  }
}

export class BillingConflictError extends Error {
  readonly code = "BILLING_CONFLICT";

  constructor(message: string) {
    super(message);
    this.name = "BillingConflictError";
  }
}

export class StripeWebhookSignatureError extends Error {
  readonly code = "INVALID_SIGNATURE";

  constructor(message = "Invalid signature") {
    super(message);
    this.name = "StripeWebhookSignatureError";
  }
}
