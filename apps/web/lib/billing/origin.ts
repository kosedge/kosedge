import "server-only";

import { BillingConfigError } from "@/lib/billing/errors";

function firstHttpUrl(value: string | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\/$/, "");
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function getBillingOrigin(): string {
  const origin =
    firstHttpUrl(process.env.AUTH_URL) ??
    firstHttpUrl(process.env.SITE_URL) ??
    (process.env.NODE_ENV === "development" ? "http://127.0.0.1:3000" : null);
  if (!origin) {
    throw new BillingConfigError(
      "AUTH_URL is required for Stripe Checkout return URLs",
    );
  }
  return origin;
}
