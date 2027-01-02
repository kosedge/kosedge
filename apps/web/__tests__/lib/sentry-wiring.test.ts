import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SENTRY_BUILD_OPTIONS } from "@/lib/sentry-build-options";
import { sentryDsnFromEnv, sentryRuntimeHooks } from "@/lib/sentry-runtime";
import {
  sentryBeforeBreadcrumb,
  sentryBeforeSend,
  sentryBeforeSendTransaction,
} from "@/lib/sentry-scrub";

describe("sentryRuntimeHooks", () => {
  it("attaches beforeSend, beforeBreadcrumb, and beforeSendTransaction to the scrubber", () => {
    expect(sentryRuntimeHooks.beforeSend).toBe(sentryBeforeSend);
    expect(sentryRuntimeHooks.beforeBreadcrumb).toBe(sentryBeforeBreadcrumb);
    expect(sentryRuntimeHooks.beforeSendTransaction).toBe(
      sentryBeforeSendTransaction,
    );
  });

  it("does not init when DSN is unset (no network in CI)", () => {
    expect(sentryDsnFromEnv(undefined)).toBeUndefined();
    expect(sentryDsnFromEnv("")).toBeUndefined();
    expect(sentryDsnFromEnv("https://example.ingest.sentry.io/1")).toBe(
      "https://example.ingest.sentry.io/1",
    );
  });
});

describe("Sentry Next.js wiring", () => {
  it("instrumentation.ts registers server/edge configs and onRequestError", () => {
    const src = readFileSync(
      path.join(process.cwd(), "instrumentation.ts"),
      "utf8",
    );
    expect(src).toContain("export async function register");
    expect(src).toContain("onRequestError");
    expect(src).toContain("captureRequestError");
    expect(src).toContain("./sentry.server.config");
    expect(src).toContain("./sentry.edge.config");
  });

  it("instrumentation-client.ts loads the client config", () => {
    const src = readFileSync(
      path.join(process.cwd(), "instrumentation-client.ts"),
      "utf8",
    );
    expect(src).toContain("./sentry.client.config");
  });

  it("next.config wraps withSentryConfig without sourcemaps, auth token, or new env", () => {
    const src = readFileSync(
      path.join(process.cwd(), "next.config.ts"),
      "utf8",
    );
    expect(src).toContain("withSentryConfig");
    expect(src).toContain("SENTRY_BUILD_OPTIONS");
    expect(src).not.toContain("SENTRY_AUTH_TOKEN");
    expect(src).not.toContain("authToken");
    expect(SENTRY_BUILD_OPTIONS.sourcemaps.disable).toBe(true);
    expect(SENTRY_BUILD_OPTIONS.release.create).toBe(false);
    expect(SENTRY_BUILD_OPTIONS.release.finalize).toBe(false);
  });
});
