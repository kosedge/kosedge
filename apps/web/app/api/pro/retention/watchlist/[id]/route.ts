import {
  retentionErrorResponse,
  retentionJson,
  withRetentionUser,
} from "@/lib/retention/http";
import { getRetentionRepository } from "@/lib/retention/store";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const gated = await withRetentionUser();
  if ("response" in gated) return gated.response;
  try {
    const { id } = await params;
    const item = await getRetentionRepository().removeWatchlist(
      gated.gate.userId,
      id,
    );
    return retentionJson({ item, removed: true });
  } catch (err) {
    return retentionErrorResponse(err);
  }
}
