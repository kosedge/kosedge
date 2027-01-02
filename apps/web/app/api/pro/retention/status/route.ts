import {
  createWiredDeliveryChannel,
  listWiredDeliveryChannelKinds,
} from "@/lib/retention/delivery";
import { retentionJson, withRetentionUser } from "@/lib/retention/http";
import { getWiredRetentionStoreImpl } from "@/lib/retention/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const gated = await withRetentionUser();
  if ("response" in gated) return gated.response;
  const channel = createWiredDeliveryChannel();
  return retentionJson({
    store: getWiredRetentionStoreImpl(),
    productionDbWrites: getWiredRetentionStoreImpl() === "db",
    delivery: {
      kind: channel.kind,
      wired: listWiredDeliveryChannelKinds(),
      liveSends: false,
    },
    report: {
      view: "in-app",
      sent: false,
    },
  });
}
