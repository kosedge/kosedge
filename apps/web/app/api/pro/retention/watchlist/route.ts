import {
  readJsonBody,
  retentionErrorResponse,
  retentionJson,
  withRetentionUser,
} from "@/lib/retention/http";
import { getRetentionRepository } from "@/lib/retention/store";
import { parseWatchlistCreate } from "@/lib/retention/validate";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const gated = await withRetentionUser();
    if ("response" in gated) return gated.response;
    const items = await getRetentionRepository().listWatchlist(
      gated.gate.userId,
    );
    return retentionJson({ items, count: items.length });
  } catch (err) {
    return retentionErrorResponse(err);
  }
}

export async function POST(req: Request) {
  const gated = await withRetentionUser();
  if ("response" in gated) return gated.response;
  try {
    const input = parseWatchlistCreate(await readJsonBody(req));
    const item = await getRetentionRepository().addWatchlist(
      gated.gate.userId,
      input,
    );
    return retentionJson({ item }, 201);
  } catch (err) {
    return retentionErrorResponse(err);
  }
}
