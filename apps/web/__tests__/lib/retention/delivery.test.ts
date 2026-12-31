import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  createWiredDeliveryChannel,
  listWiredDeliveryChannelKinds,
  NoOpAlertDeliveryChannel,
  WIRED_DELIVERY_CHANNELS,
} from "@/lib/retention/delivery";
import { getWiredRetentionStoreImpl } from "@/lib/retention/store";

const DELIVERY_SRC = readFileSync(
  path.join(process.cwd(), "lib/retention/delivery.ts"),
  "utf8",
);
const STORE_SRC = readFileSync(
  path.join(process.cwd(), "lib/retention/store.ts"),
  "utf8",
);

describe("retention delivery channel wiring", () => {
  it("wires only the no-op channel", () => {
    expect(Object.keys(WIRED_DELIVERY_CHANNELS)).toEqual(["noop"]);
    expect(listWiredDeliveryChannelKinds()).toEqual(["noop"]);
    const channel = createWiredDeliveryChannel();
    expect(channel).toBeInstanceOf(NoOpAlertDeliveryChannel);
    expect(channel.kind).toBe("noop");
  });

  it("send() never marks a payload delivered", async () => {
    const result = await createWiredDeliveryChannel().send({
      id: "p1",
      userId: "u1",
      hit: {
        ruleId: "ar1",
        ruleKind: "LINE_MOVE",
        eventId: "e1",
        eventType: "line_move",
        reason: "test",
        label: "test",
        delivery: "noop",
      },
    });
    expect(result.delivered).toBe(false);
    expect(result.skipped).toBe(true);
    expect(result.channel).toBe("noop");
  });

  it("does not import email, push, or SMS provider SDKs", () => {
    expect(DELIVERY_SRC).not.toMatch(
      /nodemailer|twilio|resend|sendgrid|postmark|mailgun|firebase-admin|web-push|@aws-sdk\/client-ses|@aws-sdk\/client-sns|onesignal|pusher/i,
    );
    expect(DELIVERY_SRC).not.toMatch(/from ["']nodemailer["']/);
  });

  it("does not wire a Prisma store (no production DB writes)", () => {
    expect(getWiredRetentionStoreImpl()).toBe("memory");
    expect(STORE_SRC).not.toMatch(
      /PrismaClient|#prisma|from ["']@\/lib\/db["']/,
    );
    expect(STORE_SRC).toMatch(/InMemoryRetentionStore/);
  });
});
