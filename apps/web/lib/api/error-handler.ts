// apps/web/lib/api/error-handler.ts
import { NextResponse } from "next/server";
import { logError } from "@/lib/logger";
import { ZodError } from "zod";
import {
  ACCOUNT_UNAVAILABLE_CODE,
  ACCOUNT_UNAVAILABLE_COPY,
  isAccountDatabaseUnavailable,
  logAccountDatabaseOutage,
} from "@/lib/auth/account-unavailable";

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public code?: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function handleApiError(error: unknown): NextResponse {
  if (isAccountDatabaseUnavailable(error)) {
    logAccountDatabaseOutage("api", error);
    return NextResponse.json(
      {
        error: ACCOUNT_UNAVAILABLE_COPY,
        code: ACCOUNT_UNAVAILABLE_CODE,
      },
      { status: 503 },
    );
  }

  // Non-outage path: logError strips Prisma client + driver message/stack/args.
  // ACCOUNT_UNAVAILABLE is logged only by logAccountDatabaseOutage above.
  if (error instanceof Error) {
    logError(error, {
      apiError: true,
    });
  }

  // Handle known error types
  if (error instanceof ApiError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
        ...(error.details != null ? { details: error.details } : {}),
      },
      { status: error.statusCode },
    );
  }

  // Handle Zod validation errors
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Validation failed",
        code: "VALIDATION_ERROR",
        issues: error.issues,
      },
      { status: 400 },
    );
  }

  // Handle generic errors
  if (error instanceof Error) {
    // Don't expose internal error messages in production
    const isDevelopment = process.env.NODE_ENV === "development";
    return NextResponse.json(
      {
        error: isDevelopment ? error.message : "An internal error occurred",
        code: "INTERNAL_ERROR",
        ...(isDevelopment ? { stack: error.stack } : {}),
      },
      { status: 500 },
    );
  }

  // Handle unknown errors
  return NextResponse.json(
    {
      error: "An unknown error occurred",
      code: "UNKNOWN_ERROR",
    },
    { status: 500 },
  );
}

export function withErrorHandler<TArgs extends unknown[]>(
  handler: (...args: TArgs) => Promise<NextResponse>,
): (...args: TArgs) => Promise<NextResponse> {
  return async (...args: TArgs) => {
    try {
      return await handler(...args);
    } catch (error) {
      return handleApiError(error);
    }
  };
}
