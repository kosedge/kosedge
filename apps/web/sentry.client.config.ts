// apps/web/sentry.client.config.ts
import * as Sentry from "@sentry/nextjs";
import { sentryDsnFromEnv, sentryRuntimeHooks } from "./lib/sentry-runtime";

const dsn = sentryDsnFromEnv(process.env.NEXT_PUBLIC_SENTRY_DSN);
if (dsn) {
  Sentry.init({
    dsn,
    tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1.0,
    debug: process.env.NODE_ENV === "development",
    replaysOnErrorSampleRate: 1.0,
    replaysSessionSampleRate: 0.1,
    integrations: [
      Sentry.replayIntegration({
        maskAllText: true,
        blockAllMedia: true,
      }),
    ],
    ...sentryRuntimeHooks,
  });
}
