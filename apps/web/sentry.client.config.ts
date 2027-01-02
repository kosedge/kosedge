// apps/web/sentry.client.config.ts
import * as Sentry from "@sentry/nextjs";
import { sentryDsnFromEnv, sentryRuntimeHooks } from "./lib/sentry-runtime";
import {
  hasAnalyticsConsent,
  subscribeAnalyticsConsent,
} from "./lib/analytics/consent";

const SESSION_SAMPLE_RATE = 0.1;

const dsn = sentryDsnFromEnv(process.env.NEXT_PUBLIC_SENTRY_DSN);
if (dsn) {
  Sentry.init({
    dsn,
    tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1.0,
    debug: process.env.NODE_ENV === "development",
    replaysOnErrorSampleRate: 1.0,
    replaysSessionSampleRate: SESSION_SAMPLE_RATE,
    ...sentryRuntimeHooks,
  });

  // Error reporting and performance data run regardless of consent.
  // Session replay is loaded only after the visitor chooses Accept.
  if (typeof window !== "undefined") {
    type Replay = ReturnType<
      (typeof import("./lib/sentry-replay"))["replayIntegration"]
    >;
    let replay: Replay | undefined;
    let active = false;
    let loading = false;
    let transportGuarded = false;
    let stopping: Promise<void> = Promise.resolve();

    try {
      const transport = Sentry.getClient()?.getTransport();
      if (transport) {
        const send = transport.send.bind(transport);
        transport.send = (envelope) => {
          const isReplay = envelope[1].some(
            ([header]) =>
              header.type === "replay_event" ||
              header.type === "replay_recording",
          );
          // Drop buffered, flushed or retried replay data after consent is withdrawn.
          if (isReplay && !hasAnalyticsConsent()) return Promise.resolve({});
          return send(envelope);
        };
        transportGuarded = true;
      }
    } catch {
      // Without a transport guard, replay stays off. Error reporting continues.
    }

    const syncReplay = async () => {
      try {
        if (!hasAnalyticsConsent()) {
          if (active && replay) {
            active = false;
            stopping = replay.stop().then(
              () => undefined,
              () => undefined,
            );
          }
          return;
        }
        if (!transportGuarded || active || loading) return;

        loading = true;
        try {
          await stopping;
          if (!hasAnalyticsConsent()) return;
          if (replay) {
            // Re-accepting on the same page keeps the original sampling rates.
            if (Math.random() < SESSION_SAMPLE_RATE) replay.start();
            else replay.startBuffering();
            active = true;
            return;
          }
          const mod = await import("./lib/sentry-replay");
          if (!hasAnalyticsConsent()) return;
          const instance = mod.replayIntegration({
            maskAllText: true,
            blockAllMedia: true,
          });
          Sentry.addIntegration(instance);
          replay = instance;
          active = true;
          if (!hasAnalyticsConsent()) {
            active = false;
            stopping = instance.stop().then(
              () => undefined,
              () => undefined,
            );
          }
        } finally {
          loading = false;
        }
      } catch {
        // Replay is optional; a loading failure must not affect error reporting.
      }
    };

    subscribeAnalyticsConsent(() => {
      void syncReplay();
    });
    void syncReplay();
  }
}
