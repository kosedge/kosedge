import { NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandler, ApiError } from "@/lib/api/error-handler";
import { consumePasswordReset } from "@/lib/auth/account-lifecycle";
import { readJsonObject } from "@/lib/auth/request-ip";

const schema = z.object({
  token: z.string().min(1),
  password: z.string().min(8),
});

async function resetPasswordHandler(req: Request): Promise<NextResponse> {
  const parsed = schema.safeParse(await readJsonObject(req));
  if (!parsed.success) {
    throw new ApiError(
      400,
      "Invalid input",
      "VALIDATION_ERROR",
      parsed.error.issues,
    );
  }

  const result = await consumePasswordReset({
    token: parsed.data.token,
    password: parsed.data.password,
  });
  return NextResponse.json(
    { message: result.message },
    { status: result.status },
  );
}

export const POST = withErrorHandler(resetPasswordHandler);
