import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { withErrorHandler, ApiError } from "@/lib/api/error-handler";
import { getAccountLifecycle } from "@/lib/auth/account-lifecycle";
import { readClientIp, readJsonObject } from "@/lib/auth/request-ip";
import {
  CSRF_REJECT_CODE,
  isSameOriginBrowserRequest,
} from "@/lib/auth/same-origin";
import { takeDeleteReauthAttempt } from "@/lib/auth/delete-reauth-limit";
import { comparePasswordOrDummy } from "@/lib/auth/password";
import { prisma } from "@/lib/db";

const GENERIC_ACTION_ERROR = "Request failed. Please try again.";

const postSchema = z.object({
  type: z.enum(["export", "delete"]),
  confirmPassword: z.string().max(200).optional(),
});

function requireSameOrigin(req: Request): void {
  if (!isSameOriginBrowserRequest(req)) {
    throw new ApiError(403, GENERIC_ACTION_ERROR, CSRF_REJECT_CODE);
  }
}

async function requireUserId(): Promise<string> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    throw new ApiError(401, "Unauthorized", "UNAUTHENTICATED");
  }
  return userId;
}

async function requireDeleteReauth(
  req: Request,
  userId: string,
  confirmPassword: string | undefined,
): Promise<void> {
  const ip = readClientIp(req);
  if (!(await takeDeleteReauthAttempt(userId, ip))) {
    throw new ApiError(429, GENERIC_ACTION_ERROR, "RATE_LIMIT_EXCEEDED");
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { password: true },
  });
  const ok = await comparePasswordOrDummy(
    confirmPassword ?? "",
    user?.password,
  );
  if (!ok) {
    throw new ApiError(401, GENERIC_ACTION_ERROR, "REAUTH_REQUIRED");
  }
}

async function postHandler(req: Request): Promise<NextResponse> {
  requireSameOrigin(req);
  const userId = await requireUserId();
  const parsed = postSchema.safeParse(await readJsonObject(req));
  if (!parsed.success) {
    throw new ApiError(
      400,
      "Invalid input",
      "VALIDATION_ERROR",
      parsed.error.issues,
    );
  }

  if (parsed.data.type === "delete") {
    await requireDeleteReauth(req, userId, parsed.data.confirmPassword);
  }

  const type = parsed.data.type === "export" ? "EXPORT" : "DELETE";
  const record = await getAccountLifecycle().createDataRequest({
    userId,
    type,
  });

  return NextResponse.json(
    {
      id: record.id,
      type: parsed.data.type,
      status: "received",
      message:
        type === "EXPORT"
          ? "Export request received. Fulfillment is not implemented in this draft."
          : "Delete request received. Fulfillment is not implemented in this draft.",
    },
    { status: 201 },
  );
}

async function getHandler(req: Request): Promise<NextResponse> {
  requireSameOrigin(req);
  const userId = await requireUserId();
  const records = await getAccountLifecycle().listDataRequests(userId);
  return NextResponse.json({
    requests: records.map((row) => ({
      id: row.id,
      type: row.type.toLowerCase(),
      status: row.status.toLowerCase(),
      createdAt: row.createdAt.toISOString(),
    })),
  });
}

export const POST = withErrorHandler(postHandler);
export const GET = withErrorHandler(getHandler);
