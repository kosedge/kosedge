import type { AlertDeliveryPayload, AlertDeliveryResult } from "./types";

/**
 * Delivery is an interface with a single no-op implementation.
 * No email, push, or SMS provider SDKs are imported or constructed here.
 */
export interface AlertDeliveryChannel {
  readonly kind: "noop";
  send(payload: AlertDeliveryPayload): Promise<AlertDeliveryResult>;
}

export class NoOpAlertDeliveryChannel implements AlertDeliveryChannel {
  readonly kind = "noop" as const;

  async send(payload: AlertDeliveryPayload): Promise<AlertDeliveryResult> {
    return {
      attempted: true,
      delivered: false,
      skipped: true,
      channel: "noop",
      reason:
        "no-op: live email, push, and SMS sends are not wired on this channel",
      payloadId: payload.id,
    };
  }
}

/** Registry of constructed channels. Only noop is present. */
export const WIRED_DELIVERY_CHANNELS = Object.freeze({
  noop: NoOpAlertDeliveryChannel,
});

export function createWiredDeliveryChannel(): AlertDeliveryChannel {
  return new NoOpAlertDeliveryChannel();
}

export function listWiredDeliveryChannelKinds(): Array<"noop"> {
  return Object.keys(WIRED_DELIVERY_CHANNELS) as Array<"noop">;
}
