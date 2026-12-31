// apps/web/instrumentation.ts
// Next.js loads this hook. sentry.*.config.ts are not loaded unless imported here
// (server/edge) or via withSentryConfig / instrumentation-client (browser).
import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

export const onRequestError = Sentry.captureRequestError;
