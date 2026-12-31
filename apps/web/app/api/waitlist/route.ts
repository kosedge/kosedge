import { NextResponse } from "next/server";
import { withErrorHandler, ApiError } from "@/lib/api/error-handler";
import { isWaitlistCaptureEnabled } from "@/lib/waitlist/flags";
import {
  getWaitlistRateLimiter,
  waitlistClientKey,
} from "@/lib/waitlist/rate-limit";
import { joinWaitlist } from "@/lib/waitlist/service";
import { parseWaitlistJoin } from "@/lib/waitlist/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function closed(): NextResponse {
  return NextResponse.json(
    { error: "Not found", code: "NOT_FOUND" },
    { status: 404 },
  );
}

async function joinHandler(req: Request): Promise<NextResponse> {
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError(400, "Invalid JSON", "VALIDATION_ERROR");
  }

  const parsed = parseWaitlistJoin(body);
  if (!parsed.ok) {
    throw new ApiError(400, "Invalid input", "VALIDATION_ERROR", parsed.issues);
  }

  const result = await joinWaitlist(parsed.data);
  return NextResponse.json(result, { status: 200 });
}

export const POST = withErrorHandler(joinHandler);

export async function GET(): Promise<NextResponse> {
  if (!isWaitlistCaptureEnabled()) {
    return closed();
  }
  return NextResponse.json(
    { error: "Method not allowed", code: "METHOD_NOT_ALLOWED" },
    { status: 405, headers: { Allow: "POST" } },
  );
}
