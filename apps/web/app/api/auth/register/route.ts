// apps/web/app/api/auth/register/route.ts
import { hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { withErrorHandler, ApiError } from "@/lib/api/error-handler";
import { requestEmailVerification } from "@/lib/auth/account-lifecycle";
import { normalizeAccountEmail } from "@/lib/auth/account-tokens";
import {
  isUniqueConstraintError,
  registerAcceptedResponse,
  settleAuthEnumerationResponse,
} from "@/lib/auth/enumeration";
import { queueExistingAccountNotice } from "@/lib/auth/mail-sender";
import { BCRYPT_COST } from "@/lib/auth/password";
import { readClientIp } from "@/lib/auth/request-ip";

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1).optional(),
});

async function registerHandler(req: Request) {
  const startedAt = Date.now();
  const body = await req.json();
  const parsed = registerSchema.safeParse(body);

  if (!parsed.success) {
    throw new ApiError(
      400,
      "Invalid input",
      "VALIDATION_ERROR",
      parsed.error.issues,
    );
  }

  const email = normalizeAccountEmail(parsed.data.email);
  const { password, name } = parsed.data;

  // Always hash so a duplicate email does not skip bcrypt.
  const hashedPassword = await hash(password, BCRYPT_COST);

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    try {
      await queueExistingAccountNotice(email);
    } catch {
      // Notice is best-effort; the HTTP body stays identical.
    }
    return settleAuthEnumerationResponse(startedAt, registerAcceptedResponse());
  }

  try {
    await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name: name ?? null,
      },
      select: {
        id: true,
      },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      try {
        await queueExistingAccountNotice(email);
      } catch {
        // Notice is best-effort; a duplicate must never look like an error.
      }
      return settleAuthEnumerationResponse(
        startedAt,
        registerAcceptedResponse(),
      );
    }
    throw error;
  }

  try {
    await requestEmailVerification({ email, ip: readClientIp(req) });
  } catch {
    // Signup accepted even if verification token/mail cannot be issued.
  }

  return settleAuthEnumerationResponse(startedAt, registerAcceptedResponse());
}

export const POST = withErrorHandler(registerHandler);
