import { evaluateAlertRules } from "@/lib/retention/alert-rules";
import { createWiredDeliveryChannel } from "@/lib/retention/delivery";
import {
  retentionErrorResponse,
  retentionJson,
  withRetentionUser,
} from "@/lib/retention/http";
import { getRetentionRepository } from "@/lib/retention/store";
import {
  SYNTHETIC_NOW_ISO,
  syntheticAlertEvents,
} from "@/lib/retention/synthetic-fixtures";

export const dynamic = "force-dynamic";

/**
 * Preview which configured rules would fire on DEV/synthetic fixtures.
 * Does not send. The wired channel is no-op and is not invoked here.
 */
export async function POST() {
  try {
    const gated = await withRetentionUser();
    if ("response" in gated) return gated.response;

    const repo = getRetentionRepository();
    const [watchlist, rules, prefs] = await Promise.all([
      repo.listWatchlist(gated.gate.userId),
      repo.listAlertRules(gated.gate.userId),
      repo.getPrefs(gated.gate.userId),
    ]);

    const hits = evaluateAlertRules({
      rules,
      events: syntheticAlertEvents(),
      prefs,
      watchlist,
      now: SYNTHETIC_NOW_ISO,
      watchlistOnly: true,
    });

    const channel = createWiredDeliveryChannel();

    return retentionJson({
      now: SYNTHETIC_NOW_ISO,
      source: "synthetic",
      delivery: {
        kind: channel.kind,
        sent: false,
        wired: ["noop"],
      },
      hits,
      count: hits.length,
    });
  } catch (err) {
    return retentionErrorResponse(err);
  }
}
