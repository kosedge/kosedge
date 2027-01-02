import { validatePrefsPatch } from "@/lib/retention/prefs";
import {
  readJsonBody,
  retentionErrorResponse,
  retentionJson,
  withRetentionUser,
} from "@/lib/retention/http";
import { getRetentionRepository } from "@/lib/retention/store";
import type { UpsertRetentionPrefsInput } from "@/lib/retention/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const gated = await withRetentionUser();
    if ("response" in gated) return gated.response;
    const prefs = await getRetentionRepository().getPrefs(gated.gate.userId);
    return retentionJson({ prefs, namespace: "UserRetentionPrefs" });
  } catch (err) {
    return retentionErrorResponse(err);
  }
}

export async function PUT(req: Request) {
  const gated = await withRetentionUser();
  if ("response" in gated) return gated.response;
  try {
    const body = (await readJsonBody(req)) as UpsertRetentionPrefsInput;
    validatePrefsPatch(body);
    const prefs = await getRetentionRepository().upsertPrefs(
      gated.gate.userId,
      body,
    );
    return retentionJson({ prefs, namespace: "UserRetentionPrefs" });
  } catch (err) {
    return retentionErrorResponse(err);
  }
}
