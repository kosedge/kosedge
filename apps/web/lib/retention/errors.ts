export class RetentionConflictError extends Error {
  readonly status = 409 as const;
  constructor(message: string) {
    super(message);
    this.name = "RetentionConflictError";
  }
}

export class RetentionNotFoundError extends Error {
  readonly status = 404 as const;
  constructor(message: string) {
    super(message);
    this.name = "RetentionNotFoundError";
  }
}

export class RetentionValidationError extends Error {
  readonly status = 400 as const;
  constructor(message: string) {
    super(message);
    this.name = "RetentionValidationError";
  }
}
