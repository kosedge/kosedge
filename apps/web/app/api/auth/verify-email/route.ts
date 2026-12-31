import { NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandler, ApiError } from "@/lib/api/error-handler";
import { consumeEmailVerification } from "@/lib/auth/account-lifecycle";
import { readJsonObject, tokenFromRequest } from "@/lib/auth/request-ip";

const schema = z.object({
  token: z.string().min(1),
});

async function verifyEmailHandler(req: Request): Promise<NextResponse> {
  const body = req.method === "GET" ? {} : await readJsonObject(req);
  const parsed = schema.safeParse({ token: tokenFromRequest(req, body) });
  if (!parsed.success) {
    throw new ApiError(
      400,
      "Invalid input",
      "VALIDATION_ERROR",
      parsed.error.issues,
    );
  }

  const result = await consumeEmailVerification({ token: parsed.data.token });
  return NextResponse.json(
    { message: result.message },
    { status: result.status },
  );
}

export const GET = withErrorHandler(verifyEmailHandler);
export const POST = withErrorHandler(verifyEmailHandler);
