import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getProAccessState } from "@/lib/auth/pro";
import {
  PREFERENCES_SAVE_UNAVAILABLE_MESSAGE,
  PREFERENCES_UNAVAILABLE_MESSAGE,
  getPreferenceStore,
  getPreferenceStoreImpl,
  isPreferenceStoreUnavailable,
  parsePreferenceInput,
} from "@/lib/preferences";

export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

async function entitledUserId(): Promise<string | Response> {
  const access = await getProAccessState();
  if (access === "unauthenticated") {
    return jsonError("Sign in required.", 401);
  }
  if (access !== "authorized") {
    return jsonError("Pro subscription required.", 403);
  }
  const session = await auth();
  return session?.user?.id ?? "pro-preview";
}

export async function GET() {
  const userId = await entitledUserId();
  if (userId instanceof Response) return userId;
  try {
    const record = await getPreferenceStore().get(userId);
    return NextResponse.json({
      preferences: record,
      store: getPreferenceStoreImpl(),
    });
  } catch (err) {
    if (isPreferenceStoreUnavailable(err)) {
      return NextResponse.json(
        {
          error: PREFERENCES_UNAVAILABLE_MESSAGE,
          code: "PREFERENCES_UNAVAILABLE",
          preferences: null,
        },
        { status: 503 },
      );
    }
    throw err;
  }
}

export async function PUT(request: Request) {
  const userId = await entitledUserId();
  if (userId instanceof Response) return userId;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError("Invalid JSON.", 400);
  }

  const parsed = parsePreferenceInput(raw);
  if ("error" in parsed) {
    return jsonError(parsed.error, 400);
  }

  try {
    const preferences = await getPreferenceStore().save(userId, parsed);
    return NextResponse.json({
      preferences,
      store: getPreferenceStoreImpl(),
    });
  } catch (err) {
    if (isPreferenceStoreUnavailable(err)) {
      return NextResponse.json(
        {
          error:
            err instanceof Error && err.message
              ? err.message
              : PREFERENCES_SAVE_UNAVAILABLE_MESSAGE,
          code: "PREFERENCES_UNAVAILABLE",
          saved: false,
        },
        { status: 503 },
      );
    }
    throw err;
  }
}
