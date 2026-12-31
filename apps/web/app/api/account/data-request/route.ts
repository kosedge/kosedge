import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { withErrorHandler, ApiError } from "@/lib/api/error-handler";
import { getAccountLifecycle } from "@/lib/auth/account-lifecycle";
import { readJsonObject } from "@/lib/auth/request-ip";

const postSchema = z.object({
  type: z.enum(["export", "delete"]),
});

async function requireUserId(): Promise<string> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    throw new ApiError(401, "Unauthorized", "UNAUTHENTICATED");
  }
  return userId;
}

async function postHandler(req: Request): Promise<NextResponse> {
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

async function getHandler(): Promise<NextResponse> {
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
