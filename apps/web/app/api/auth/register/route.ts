// apps/web/app/api/auth/register/route.ts
import { hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { withErrorHandler, ApiError } from "@/lib/api/error-handler";
import { requestEmailVerification } from "@/lib/auth/account-lifecycle";
import { normalizeAccountEmail } from "@/lib/auth/account-tokens";
import { findUsersByEmailCaseFolded } from "@/lib/auth/email-case-fold";
import {
  enqueueAuthSideEffect,
  isUniqueConstraintError,
  registerAcceptedResponse,
  REGISTER_ENUMERATION_MIN_RESPONSE_MS,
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

function settleRegister<T>(startedAt: number, result: T): Promise<T> {
  return settleAuthEnumerationResponse(
    startedAt,
    result,
    REGISTER_ENUMERATION_MIN_RESPONSE_MS,
  );
}

async function registerHandler(req: Request) {
  const startedAt = Date.now();
  try {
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

    const matches = await findUsersByEmailCaseFolded(email);
    const existingUser = matches.length === 1 ? matches[0] : undefined;
    if (matches.length >= 1) {
      enqueueAuthSideEffect(() => queueExistingAccountNotice(email));
      if (existingUser) {
        // Second round-trip so this path is not hash+return versus hash+create.
        await prisma.user.findFirst({
          where: { id: existingUser.id },
          select: { id: true },
        });
      }
      return settleRegister(startedAt, registerAcceptedResponse());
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
        enqueueAuthSideEffect(() => queueExistingAccountNotice(email));
        return settleRegister(startedAt, registerAcceptedResponse());
      }
      throw error;
    }

    enqueueAuthSideEffect(async () => {
      await requestEmailVerification({ email, ip: readClientIp(req) });
    });

    return settleRegister(startedAt, registerAcceptedResponse());
  } catch (error) {
    await settleRegister(startedAt, undefined);
    throw error;
  }
}

export const POST = withErrorHandler(registerHandler);
