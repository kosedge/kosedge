// apps/web/lib/sentry-runtime.ts
// Shared Sentry runtime hooks. No DSN reads beyond the existing public name.
import {
  sentryBeforeBreadcrumb,
  sentryBeforeSend,
  sentryBeforeSendTransaction,
} from "@/lib/sentry-scrub";

/** True only when the existing public DSN env is a non-empty string. */
export function sentryDsnFromEnv(dsn: string | undefined): string | undefined {
  if (typeof dsn !== "string" || dsn.length === 0) return undefined;
  return dsn;
}

/** Hooks attached to every Sentry.init. Tests assert this object is wired. */
export const sentryRuntimeHooks = {
  beforeSend: sentryBeforeSend,
  beforeBreadcrumb: sentryBeforeBreadcrumb,
  beforeSendTransaction: sentryBeforeSendTransaction,
};
