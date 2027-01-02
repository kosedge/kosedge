/**
 * Typed #13 funnel event catalog. One GA4 property, no PII, no second tag.
 *
 * @see docs/product/MEASUREMENT_CONTRACT_20261231.md
 */

import { maySendFunnelEvent } from "./consent";
import { assertNoPiiFields, isPiiParamKey, valueLooksLikePii } from "./pii";

export const FUNNEL_EVENTS = {
  discovery: "ke_discovery",
  free_value_view: "ke_free_value_view",
  pricing_view: "ke_pricing_view",
  signup_start: "ke_signup_start",
  signup_complete: "ke_signup_complete",
  checkout_start: "ke_checkout_start",
  checkout_complete: "ke_checkout_complete",
  cancel: "ke_cancel",
  renewal: "ke_renewal",
} as const;

export type FunnelEventKey = keyof typeof FUNNEL_EVENTS;
export type FunnelEventName = (typeof FUNNEL_EVENTS)[FunnelEventKey];

export const FUNNEL_EVENT_KEYS = Object.keys(FUNNEL_EVENTS) as FunnelEventKey[];

export type FunnelSurface =
  | "home"
  | "insights"
  | "methodology"
  | "pricing"
  | "signup"
  | "checkout"
  | "billing"
  | "unknown";

export type FunnelPlanCode = "pro";
export type FunnelPlanInterval = "month" | "year";
export type FunnelSignupMethod = "credentials";
export type FunnelCurrency = "USD";

type SurfaceParams = {
  surface: FunnelSurface;
  /** Pathname only. Query strings are stripped (they can carry emails). */
  page_path?: string;
};

type PlanParams = {
  plan_code?: FunnelPlanCode;
  plan_interval?: FunnelPlanInterval;
};

export type FunnelEventParams = {
  discovery: SurfaceParams;
  free_value_view: SurfaceParams;
  pricing_view: SurfaceParams & PlanParams;
  signup_start: SurfaceParams & { method?: FunnelSignupMethod };
  signup_complete: SurfaceParams & { method?: FunnelSignupMethod };
  checkout_start: SurfaceParams & PlanParams;
  checkout_complete: SurfaceParams &
    PlanParams & { value?: number; currency?: FunnelCurrency };
  cancel: SurfaceParams & PlanParams;
  renewal: SurfaceParams &
    PlanParams & { value?: number; currency?: FunnelCurrency };
};

export const ALLOWED_FUNNEL_PARAM_KEYS = [
  "surface",
  "page_path",
  "plan_code",
  "plan_interval",
  "method",
  "value",
  "currency",
] as const;

export type AllowedFunnelParamKey = (typeof ALLOWED_FUNNEL_PARAM_KEYS)[number];

export type Ga4EventParams = Partial<{
  surface: FunnelSurface;
  page_path: string;
  plan_code: FunnelPlanCode;
  plan_interval: FunnelPlanInterval;
  method: FunnelSignupMethod;
  value: number;
  currency: FunnelCurrency;
}>;

export type BuiltFunnelEvent = {
  name: FunnelEventName;
  params: Ga4EventParams;
};

export type BuildFunnelEventResult =
  | { ok: true; event: BuiltFunnelEvent }
  | { ok: false; reason: string };

const ALLOWED_KEY_SET = new Set<string>(ALLOWED_FUNNEL_PARAM_KEYS);
const SURFACE_SET = new Set<FunnelSurface>([
  "home",
  "insights",
  "methodology",
  "pricing",
  "signup",
  "checkout",
  "billing",
  "unknown",
]);

function pathnameOnly(path: string): string {
  const trimmed = path.trim();
  if (!trimmed.startsWith("/")) return "/";
  const noHash = trimmed.split("#")[0] ?? trimmed;
  const noQuery = noHash.split("?")[0] ?? noHash;
  const collapsed = noQuery.replace(/\/{2,}/g, "/");
  return collapsed.length > 0 ? collapsed.slice(0, 100) : "/";
}

function currentPagePath(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return pathnameOnly(window.location.pathname || "/");
  } catch {
    return undefined;
  }
}

function sanitizePagePath(
  rawPath: unknown,
): { ok: true; path?: string } | { ok: false; reason: string } {
  if (rawPath === undefined) return { ok: true, path: currentPagePath() };
  if (typeof rawPath !== "string") {
    return { ok: false, reason: "invalid_page_path" };
  }
  if (valueLooksLikePii(rawPath) && !rawPath.startsWith("/")) {
    return { ok: false, reason: "pii_value:page_path" };
  }
  const path = pathnameOnly(rawPath);
  if (valueLooksLikePii(path)) {
    return { ok: false, reason: "pii_value:page_path" };
  }
  return { ok: true, path };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Pure builder: validates, strips query strings, rejects PII. Does not send.
 */
export function buildFunnelEvent<K extends FunnelEventKey>(
  key: K,
  params: FunnelEventParams[K],
): BuildFunnelEventResult {
  const name = FUNNEL_EVENTS[key];
  if (!name) {
    return { ok: false, reason: "unknown_event" };
  }

  const raw = { ...(params as Record<string, unknown>) };

  for (const field of Object.keys(raw)) {
    if (isPiiParamKey(field)) {
      return { ok: false, reason: `pii_key:${field}` };
    }
    if (!ALLOWED_KEY_SET.has(field)) {
      return { ok: false, reason: `unknown_param:${field}` };
    }
  }

  const out: Ga4EventParams = {};
  const surface = raw.surface;
  if (
    typeof surface !== "string" ||
    !SURFACE_SET.has(surface as FunnelSurface)
  ) {
    return { ok: false, reason: "invalid_surface" };
  }
  out.surface = surface as FunnelSurface;

  const pagePath = sanitizePagePath(raw.page_path);
  if (!pagePath.ok) return pagePath;
  if (pagePath.path) out.page_path = pagePath.path;

  if (raw.plan_code !== undefined) {
    if (raw.plan_code !== "pro")
      return { ok: false, reason: "invalid_plan_code" };
    out.plan_code = "pro";
  }

  if (raw.plan_interval !== undefined) {
    if (raw.plan_interval !== "month" && raw.plan_interval !== "year") {
      return { ok: false, reason: "invalid_plan_interval" };
    }
    out.plan_interval = raw.plan_interval;
  }

  if (raw.method !== undefined) {
    if (raw.method !== "credentials") {
      return { ok: false, reason: "invalid_method" };
    }
    out.method = "credentials";
  }

  if (raw.value !== undefined) {
    if (!isFiniteNumber(raw.value) || raw.value < 0) {
      return { ok: false, reason: "invalid_value" };
    }
    out.value = raw.value;
  }

  if (raw.currency !== undefined) {
    if (raw.currency !== "USD")
      return { ok: false, reason: "invalid_currency" };
    out.currency = "USD";
  }

  const again = assertNoPiiFields(out as Record<string, unknown>);
  if (!again.ok) return again;

  return { ok: true, event: { name, params: out } };
}

function dispatchToGa4(name: FunnelEventName, params: Ga4EventParams): boolean {
  if (typeof window === "undefined") return false;
  if (!maySendFunnelEvent(window)) return false;

  if (typeof window.gtag === "function") {
    window.gtag("event", name, params);
    return true;
  }

  // Consent granted but the deferred tag has not initialised dataLayer yet
  // (e.g. the visitor just clicked Accept). Queue on dataLayer for gtag.js.
  window.dataLayer = Array.isArray(window.dataLayer) ? window.dataLayer : [];
  window.dataLayer.push(["event", name, params]);
  return true;
}

export type TrackFunnelEventResult =
  | { ok: true; sent: boolean; event: BuiltFunnelEvent }
  | { ok: false; reason: string };

/**
 * Validate + send a catalog event on the existing GA4 tag.
 * Never throws. Server / missing gtag / denied consent → no send.
 */
export function trackFunnelEvent<K extends FunnelEventKey>(
  key: K,
  params: FunnelEventParams[K],
): TrackFunnelEventResult {
  const built = buildFunnelEvent(key, params);
  if (!built.ok) return built;

  const sent = dispatchToGa4(built.event.name, built.event.params);
  return { ok: true, sent, event: built.event };
}

export function trackDiscovery(params: FunnelEventParams["discovery"]) {
  return trackFunnelEvent("discovery", params);
}

export function trackFreeValueView(
  params: FunnelEventParams["free_value_view"],
) {
  return trackFunnelEvent("free_value_view", params);
}

export function trackPricingView(params: FunnelEventParams["pricing_view"]) {
  return trackFunnelEvent("pricing_view", params);
}

export function trackSignupStart(params: FunnelEventParams["signup_start"]) {
  return trackFunnelEvent("signup_start", params);
}

export function trackSignupComplete(
  params: FunnelEventParams["signup_complete"],
) {
  return trackFunnelEvent("signup_complete", params);
}

export function trackCheckoutStart(
  params: FunnelEventParams["checkout_start"],
) {
  return trackFunnelEvent("checkout_start", params);
}

export function trackCheckoutComplete(
  params: FunnelEventParams["checkout_complete"],
) {
  return trackFunnelEvent("checkout_complete", params);
}

export function trackCancel(params: FunnelEventParams["cancel"]) {
  return trackFunnelEvent("cancel", params);
}

export function trackRenewal(params: FunnelEventParams["renewal"]) {
  return trackFunnelEvent("renewal", params);
}
