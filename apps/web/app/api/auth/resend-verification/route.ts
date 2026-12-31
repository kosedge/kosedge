import { NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandler, ApiError } from "@/lib/api/error-handler";
import { requestEmailVerification } from "@/lib/auth/account-lifecycle";
import { settleAuthEnumerationResponse } from "@/lib/auth/enumeration";
import { readClientIp, readJsonObject } from "@/lib/auth/request-ip";

const schema = z.object({
  email: z.string().email(),
});

async function resendVerificationHandler(req: Request): Promise<NextResponse> {
  const startedAt = Date.now();
  try {
    const parsed = schema.safeParse(await readJsonObject(req));
    if (!parsed.success) {
      throw new ApiError(
        400,
        "Invalid input",
        "VALIDATION_ERROR",
        parsed.error.issues,
      );
    }

    const result = await requestEmailVerification({
      email: parsed.data.email,
      ip: readClientIp(req),
    });
    return settleAuthEnumerationResponse(
      startedAt,
      NextResponse.json({ message: result.message }, { status: result.status }),
    );
  } catch (error) {
    await settleAuthEnumerationResponse(startedAt, undefined);
    throw error;
  }
}

export const POST = withErrorHandler(resendVerificationHandler);
