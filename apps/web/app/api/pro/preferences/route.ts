import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getProAccessState } from "@/lib/auth/pro";
import { getPreferenceStore, parsePreferenceInput } from "@/lib/preferences";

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
  const record = await getPreferenceStore().get(userId);
  return NextResponse.json({ preferences: record, store: "memory" });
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

  const preferences = await getPreferenceStore().save(userId, parsed);
  return NextResponse.json({ preferences, store: "memory" });
}
