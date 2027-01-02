import { generateWeeklyReport } from "@/lib/retention/report";
import {
  retentionErrorResponse,
  retentionJson,
  withRetentionUser,
} from "@/lib/retention/http";
import { getRetentionRepository } from "@/lib/retention/store";
import { SYNTHETIC_NOW_ISO } from "@/lib/retention/synthetic-fixtures";

export const dynamic = "force-dynamic";

/**
 * Weekly personalized HTML report. Viewable in-app only — never sent.
 */
export async function GET() {
  try {
    const gated = await withRetentionUser();
    if ("response" in gated) return gated.response;

    const repo = getRetentionRepository();
    const [watchlist, rules, prefs] = await Promise.all([
      repo.listWatchlist(gated.gate.userId),
      repo.listAlertRules(gated.gate.userId),
      repo.getPrefs(gated.gate.userId),
    ]);

    const report = generateWeeklyReport({
      userId: gated.gate.userId,
      watchlist,
      rules,
      prefs,
      now: SYNTHETIC_NOW_ISO,
    });

    return retentionJson(report);
  } catch (err) {
    return retentionErrorResponse(err);
  }
}
