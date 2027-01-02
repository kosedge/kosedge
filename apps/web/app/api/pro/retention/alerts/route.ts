import {
  readJsonBody,
  retentionErrorResponse,
  retentionJson,
  withRetentionUser,
} from "@/lib/retention/http";
import { getRetentionRepository } from "@/lib/retention/store";
import { parseAlertRuleCreate } from "@/lib/retention/validate";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const gated = await withRetentionUser();
    if ("response" in gated) return gated.response;
    const rules = await getRetentionRepository().listAlertRules(
      gated.gate.userId,
    );
    return retentionJson({ rules, count: rules.length });
  } catch (err) {
    return retentionErrorResponse(err);
  }
}

export async function POST(req: Request) {
  const gated = await withRetentionUser();
  if ("response" in gated) return gated.response;
  try {
    const input = parseAlertRuleCreate(await readJsonBody(req));
    const rule = await getRetentionRepository().addAlertRule(
      gated.gate.userId,
      input,
    );
    return retentionJson({ rule }, 201);
  } catch (err) {
    return retentionErrorResponse(err);
  }
}
