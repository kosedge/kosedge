import {
  readJsonBody,
  retentionErrorResponse,
  retentionJson,
  withRetentionUser,
} from "@/lib/retention/http";
import { getRetentionRepository } from "@/lib/retention/store";
import { parseAlertRuleUpdate } from "@/lib/retention/validate";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const gated = await withRetentionUser();
  if ("response" in gated) return gated.response;
  try {
    const { id } = await params;
    const input = parseAlertRuleUpdate(await readJsonBody(req));
    const rule = await getRetentionRepository().updateAlertRule(
      gated.gate.userId,
      id,
      input,
    );
    return retentionJson({ rule });
  } catch (err) {
    return retentionErrorResponse(err);
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const gated = await withRetentionUser();
  if ("response" in gated) return gated.response;
  try {
    const { id } = await params;
    const rule = await getRetentionRepository().removeAlertRule(
      gated.gate.userId,
      id,
    );
    return retentionJson({ rule, removed: true });
  } catch (err) {
    return retentionErrorResponse(err);
  }
}
