import { retentionJson, withRetentionUser } from "@/lib/retention/http";
import { syntheticCatalog } from "@/lib/retention/synthetic-fixtures";

export const dynamic = "force-dynamic";

export async function GET() {
  const gated = await withRetentionUser();
  if ("response" in gated) return gated.response;
  return retentionJson(syntheticCatalog());
}
