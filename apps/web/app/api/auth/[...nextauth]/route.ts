// apps/web/app/api/auth/[...nextauth]/route.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { handlers } from "@/lib/auth";
import { logError } from "@/lib/logger";
import {
  ACCOUNT_UNAVAILABLE_CODE,
  ACCOUNT_UNAVAILABLE_COPY,
  isAccountDatabaseUnavailable,
  logAccountDatabaseOutage,
} from "@/lib/auth/account-unavailable";

const GENERIC_AUTH_ERROR_BODY = {
  error: "An internal error occurred",
  code: "INTERNAL_ERROR",
} as const;

function authCatchResponse(error: unknown): NextResponse {
  if (isAccountDatabaseUnavailable(error)) {
    logAccountDatabaseOutage("nextauth", error);
    return NextResponse.json(
      {
        error: ACCOUNT_UNAVAILABLE_COPY,
        code: ACCOUNT_UNAVAILABLE_CODE,
      },
      { status: 503 },
    );
  }
  if (error instanceof Error) {
    logError(error, { apiError: true, surface: "nextauth" });
  }
  return NextResponse.json(GENERIC_AUTH_ERROR_BODY, { status: 500 });
}

async function withJsonError(
  handler: (req: NextRequest) => Promise<Response>,
  req: NextRequest,
) {
  try {
    return await handler(req);
  } catch (e) {
    // Never return e.message. Uniform JSON so the client never sees HTML.
    return authCatchResponse(e);
  }
}

export const GET = (req: NextRequest) => withJsonError(handlers.GET, req);
export const POST = (req: NextRequest) => withJsonError(handlers.POST, req);
