import { NextResponse } from "next/server";
import { withErrorHandler, ApiError } from "@/lib/api/error-handler";
import { isWaitlistCaptureEnabled } from "@/lib/waitlist/flags";
import {
  getWaitlistRateLimiter,
  waitlistClientKey,
} from "@/lib/waitlist/rate-limit";
import { confirmWaitlist } from "@/lib/waitlist/service";
import { parseWaitlistConfirm } from "@/lib/waitlist/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function closed(): NextResponse {
  return NextResponse.json(
    { error: "Not found", code: "NOT_FOUND" },
    { status: 404 },
  );
}

async function readConfirmBody(req: Request): Promise<unknown> {
  if (req.method === "GET") {
    const url = new URL(req.url);
    return { token: url.searchParams.get("token") ?? "" };
  }
  try {
    return await req.json();
  } catch {
    throw new ApiError(400, "Invalid JSON", "VALIDATION_ERROR");
  }
}

async function confirmHandler(req: Request): Promise<NextResponse> {
  if (!isWaitlistCaptureEnabled()) {
    return closed();
  }

  const limiter = getWaitlistRateLimiter();
  const limited = limiter.consume(waitlistClientKey(req.headers));
  if (!limited.ok) {
    return NextResponse.json(
      {
        error: "Too many requests",
        code: "RATE_LIMIT_EXCEEDED",
        retryAfter: limited.retryAfterSec,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(limited.retryAfterSec),
          "X-RateLimit-Limit": "5",
          "X-RateLimit-Remaining": "0",
        },
      },
    );
  }

  const parsed = parseWaitlistConfirm(await readConfirmBody(req));
  if (!parsed.ok) {
    throw new ApiError(400, "Invalid input", "VALIDATION_ERROR", parsed.issues);
  }

  const result = await confirmWaitlist(parsed.data.token);
  if (!result.ok) {
    throw new ApiError(400, result.message, result.code);
  }
  return NextResponse.json(result, { status: 200 });
}

export const POST = withErrorHandler(confirmHandler);
export const GET = withErrorHandler(confirmHandler);
