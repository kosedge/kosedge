import { NextResponse } from "next/server";
import { pageDataCacheHeaders } from "@/lib/page-data-cache";
import {
  RetentionConflictError,
  RetentionNotFoundError,
  RetentionValidationError,
} from "./errors";
import { requireRetentionUser, type RetentionGate } from "./gate";

function noStoreHeaders() {
  return pageDataCacheHeaders({ cacheable: false });
}

export function retentionJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: noStoreHeaders() });
}

export async function withRetentionUser(): Promise<
  { gate: Extract<RetentionGate, { ok: true }> } | { response: NextResponse }
> {
  const gate = await requireRetentionUser();
  if (!gate.ok) {
    return { response: retentionJson({ error: gate.error }, gate.status) };
  }
  return { gate };
}

export function retentionErrorResponse(err: unknown): NextResponse {
  if (
    err instanceof RetentionValidationError ||
    err instanceof RetentionNotFoundError ||
    err instanceof RetentionConflictError
  ) {
    return retentionJson({ error: err.message }, err.status);
  }
  return retentionJson({ error: "retention request failed" }, 500);
}

export async function readJsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new RetentionValidationError("invalid JSON body");
  }
}
