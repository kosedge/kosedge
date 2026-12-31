// apps/web/lib/sentry-scrub.ts
// Pure scrubber for Sentry beforeSend / beforeBreadcrumb / beforeSendTransaction.
// No DSN, no env, no network.

const PRISMA_EXCEPTION_TYPES = new Set([
  "PrismaClientKnownRequestError",
  "PrismaClientUnknownRequestError",
  "PrismaClientRustPanicError",
  "PrismaClientInitializationError",
  "PrismaClientValidationError",
  "DatabaseError",
  "DriverAdapterError",
  "PrismaOrDbError",
  "PrismaEngineLog",
]);

const CONNECTION_CODES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "ETIMEDOUT",
  "ECONNRESET",
  "EPIPE",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "EHOSTDOWN",
  "ENETUNREACH",
  "ENETDOWN",
  "ECONNABORTED",
  "EADDRNOTAVAIL",
  "EAI_FAIL",
  "EAI_NODATA",
  "EAI_NONAME",
]);

const DROP_HEADER_NAMES = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "proxy-authorization",
  "x-api-key",
]);

const EXTRA_ALLOWLIST = new Set(["surface"]);
const CONTEXT_ALLOWLIST = new Set([
  "app",
  "device",
  "os",
  "runtime",
  "trace",
  "culture",
  "cloud_resource",
]);

/** Request bodies drop by default. No PII / payload keys. */
const BODY_ALLOWLIST = new Set<string>();

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

const TOKEN_LIKE_SEGMENT =
  /^(?:tok_|sk_|pk_|rk_|whsec_|eyJ)[A-Za-z0-9._-]{8,}$|^[A-Fa-f0-9]{32,}$|^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

const JWT_IN_TEXT_RE =
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9._-]+\.[A-Za-z0-9_-]+\b/g;
const PREFIX_TOKEN_IN_TEXT_RE =
  /\b(?:tok_|sk_|pk_|rk_|whsec_)[A-Za-z0-9._-]{8,}\b/g;
const BEARER_IN_TEXT_RE = /\bBearer\s+\S+/gi;
const HEX_TOKEN_IN_TEXT_RE = /\b[A-Fa-f0-9]{32,}\b/g;

const SENSITIVE_FRAGMENT =
  /token|secret|email|password|pass|auth|session|key|apikey/i;

const METHOD_ROUTE_RE = /^([A-Z]{3,10})\s+(\/\S*)$/;

export type SentryRequestLike = {
  cookies?: unknown;
  headers?: Record<string, string> | Array<[string, string]>;
  query_string?: string | Record<string, string> | Array<[string, string]>;
  url?: string;
  data?: unknown;
};

export type SentryExceptionLike = {
  type?: string | null;
  value?: string | null;
};

export type SentryBreadcrumbLike = {
  category?: string;
  type?: string;
  message?: string;
  data?: Record<string, unknown>;
};

export type SentryEventLike = {
  request?: SentryRequestLike;
  exception?: { values?: SentryExceptionLike[] };
  breadcrumbs?: SentryBreadcrumbLike[];
  logentry?: { message?: string };
  extra?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  transaction?: string;
};

export function isSensitiveQueryKey(key: string): boolean {
  const k = key.toLowerCase();
  if (/(token|secret|email|password|session|apikey)/.test(k)) return true;
  if (k === "api_key" || k === "api-key") return true;
  if (k === "key" || k === "pass" || k === "auth") return true;
  if (/(?:^|[_-])(key|pass|auth)(?:[_-]|$)/.test(k)) return true;
  return false;
}

function isSensitiveQueryValue(value: string): boolean {
  return EMAIL_RE.test(value) || TOKEN_LIKE_SEGMENT.test(value);
}

function dropSensitiveSearch(search: string): string {
  const trimmed = search.startsWith("?") ? search.slice(1) : search;
  if (!trimmed) return "";
  try {
    const params = new URLSearchParams(trimmed);
    const kept = new URLSearchParams();
    params.forEach((value, key) => {
      if (isSensitiveQueryKey(key)) return;
      if (isSensitiveQueryValue(value)) return;
      kept.append(key, value);
    });
    const next = kept.toString();
    return next ? `?${next}` : "";
  } catch {
    if (SENSITIVE_FRAGMENT.test(trimmed)) return "";
    return search.startsWith("?") ? search : `?${search}`;
  }
}

function decodePathSegment(seg: string): string {
  try {
    return decodeURIComponent(seg);
  } catch {
    throw new Error("malformed_percent_escape");
  }
}

function scrubPathname(pathname: string): string {
  return pathname
    .split("/")
    .map((seg) =>
      TOKEN_LIKE_SEGMENT.test(decodePathSegment(seg)) ? "[redacted]" : seg,
    )
    .join("/");
}

function scrubFragment(hash: string): string {
  if (!hash) return "";
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return "";
  if (TOKEN_LIKE_SEGMENT.test(raw) || SENSITIVE_FRAGMENT.test(raw)) {
    const next = dropSensitiveSearch(raw.includes("=") ? raw : `x=${raw}`);
    if (!raw.includes("=")) return "";
    return next ? `#${next.replace(/^\?/, "")}` : "";
  }
  return hash.startsWith("#") ? hash : `#${hash}`;
}

function scrubUrlUnchecked(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.search = dropSensitiveSearch(parsed.search).replace(/^\?/, "");
    parsed.pathname = scrubPathname(parsed.pathname);
    parsed.hash = scrubFragment(parsed.hash).replace(/^#/, "");
    return parsed.toString();
  } catch (err) {
    if (err instanceof Error && err.message === "malformed_percent_escape") {
      throw err;
    }
    const hashIdx = url.indexOf("#");
    let base = url;
    let search = "";
    let hash = "";
    if (hashIdx !== -1) {
      hash = url.slice(hashIdx);
      base = url.slice(0, hashIdx);
    }
    const qRel = base.indexOf("?");
    if (qRel !== -1) {
      search = dropSensitiveSearch(base.slice(qRel));
      base = base.slice(0, qRel);
    }
    const pathCut = base.indexOf("://");
    if (pathCut !== -1) {
      const afterHost = base.indexOf("/", pathCut + 3);
      if (afterHost !== -1) {
        base = base.slice(0, afterHost) + scrubPathname(base.slice(afterHost));
      }
    } else if (base.startsWith("/")) {
      base = scrubPathname(base);
    }
    return `${base}${search}${scrubFragment(hash)}`;
  }
}

/**
 * Scrub query/path/fragment. Malformed percent-escapes fail closed: whole URL
 * becomes `[redacted]` so beforeSend can keep the event.
 */
export function scrubUrl(url: string): string {
  try {
    return scrubUrlUnchecked(url);
  } catch {
    return "[redacted]";
  }
}

function scrubHttpRoute(route: string): string {
  const path = route.startsWith("/") ? route : `/${route}`;
  const scrubbed = scrubUrl(`https://invalid.invalid${path}`);
  if (scrubbed === "[redacted]") return "[redacted]";
  try {
    const parsed = new URL(scrubbed);
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "[redacted]";
  }
}

/** Transaction names are often `GET /path`, not absolute URLs. */
export function scrubTransactionName(name: string): string {
  try {
    const methodRoute = name.match(METHOD_ROUTE_RE);
    if (methodRoute) {
      const scrubbed = scrubHttpRoute(methodRoute[2]);
      return scrubbed === "[redacted]"
        ? "[redacted]"
        : `${methodRoute[1]} ${scrubbed}`;
    }
    if (name.startsWith("/")) return scrubHttpRoute(name);
    return scrubUrl(name);
  } catch {
    return "[redacted]";
  }
}

function scrubHeaders(
  headers: Record<string, string> | Array<[string, string]> | undefined,
): Record<string, string> | undefined {
  if (!headers) return undefined;
  if (Array.isArray(headers)) {
    const next: Record<string, string> = {};
    for (const [key, value] of headers) {
      if (DROP_HEADER_NAMES.has(key.toLowerCase())) continue;
      next[key] = value;
    }
    return next;
  }
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (DROP_HEADER_NAMES.has(key.toLowerCase())) continue;
    next[key] = value;
  }
  return next;
}

function scrubQueryString(
  query: SentryRequestLike["query_string"],
): SentryRequestLike["query_string"] {
  if (query == null) return query;
  if (typeof query === "string") {
    const next = dropSensitiveSearch(query);
    return next.startsWith("?") ? next.slice(1) : next;
  }
  if (Array.isArray(query)) {
    return query.filter(([key, value]) => {
      if (isSensitiveQueryKey(key)) return false;
      if (typeof value === "string" && isSensitiveQueryValue(value)) {
        return false;
      }
      return true;
    });
  }
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (isSensitiveQueryKey(key)) continue;
    if (isSensitiveQueryValue(value)) continue;
    next[key] = value;
  }
  return next;
}

function isPrismaException(ex: SentryExceptionLike): boolean {
  const type = ex.type ?? "";
  const value = ex.value ?? "";
  if (type && PRISMA_EXCEPTION_TYPES.has(type)) return true;
  if (/PrismaClient|Invalid prisma\.|DATABASE_URL is required/i.test(value)) {
    return true;
  }
  return false;
}

function connectionCodeFromValue(value: string): string | undefined {
  for (const code of CONNECTION_CODES) {
    if (value.includes(code)) return code;
  }
  const errno = value.match(/\b(E[A-Z0-9_]+)\b/);
  if (!errno) return undefined;
  if (/:\d+|address|EAI_/.test(value)) return errno[1];
  return undefined;
}

function scrubException(ex: SentryExceptionLike): SentryExceptionLike {
  if (isPrismaException(ex)) {
    return {
      ...ex,
      value:
        ex.type && PRISMA_EXCEPTION_TYPES.has(ex.type)
          ? ex.type
          : "PrismaOrDbError",
    };
  }
  const value = ex.value ?? "";
  const conn = connectionCodeFromValue(value);
  if (conn) {
    return { ...ex, value: conn };
  }
  return ex;
}

const BODY_MAX_DEPTH = 4;

function scrubUnknown(value: unknown, depth: number): unknown {
  if (depth > BODY_MAX_DEPTH) return "[redacted]";
  if (value == null) return value;
  if (typeof value === "string") {
    if (EMAIL_RE.test(value) || TOKEN_LIKE_SEGMENT.test(value)) {
      return "[redacted]";
    }
    if (/(password|token|secret|apikey|api[_-]?key)\s*[=:]/i.test(value)) {
      return "[redacted]";
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((v) => scrubUnknown(v, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = isSensitiveQueryKey(k)
        ? "[redacted]"
        : scrubUnknown(v, depth + 1);
    }
    return out;
  }
  return value;
}

function scrubAllowlistedObject(
  value: unknown,
  allowlist: Set<string>,
): Record<string, unknown> | undefined {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (!allowlist.has(k)) continue;
    out[k] = scrubUnknown(v, 0);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function scrubRequestBody(data: unknown): unknown {
  return scrubAllowlistedObject(data, BODY_ALLOWLIST);
}

function scrubRequest(request: SentryRequestLike): SentryRequestLike {
  const next: SentryRequestLike = { ...request };
  delete next.cookies;
  if (next.headers) next.headers = scrubHeaders(next.headers);
  if (next.query_string !== undefined) {
    next.query_string = scrubQueryString(next.query_string);
  }
  if (typeof next.url === "string") next.url = scrubUrl(next.url);
  if (next.data !== undefined) {
    const body = scrubRequestBody(next.data);
    if (body === undefined) delete next.data;
    else next.data = body;
  }
  return next;
}

function scrubExtras(
  extra: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!extra) return extra;
  return scrubAllowlistedObject(extra, EXTRA_ALLOWLIST) ?? {};
}

function scrubContexts(
  contexts: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!contexts) return contexts;
  return scrubAllowlistedObject(contexts, CONTEXT_ALLOWLIST) ?? {};
}

/**
 * Drop cookies, auth headers, sensitive query/path/fragment, non-allowlisted
 * bodies/extras/contexts. Replace Prisma and connection exception messages.
 */
export function sentryBeforeSend<T extends SentryEventLike>(event: T): T {
  const next: T = { ...event };
  if (next.request) next.request = scrubRequest(next.request);
  if (next.exception?.values) {
    next.exception = {
      ...next.exception,
      values: next.exception.values.map(scrubException),
    };
  }
  if (next.breadcrumbs) {
    next.breadcrumbs = next.breadcrumbs.map(sentryBeforeBreadcrumb);
  }
  if (
    next.logentry?.message &&
    /PrismaClient|Invalid prisma\./i.test(next.logentry.message)
  ) {
    next.logentry = { ...next.logentry, message: "PrismaOrDbError" };
  }
  if (next.extra) next.extra = scrubExtras(next.extra);
  if (next.contexts) next.contexts = scrubContexts(next.contexts);
  if (typeof next.transaction === "string") {
    next.transaction = scrubTransactionName(next.transaction);
  }
  return next;
}

export function sentryBeforeSendTransaction<T extends SentryEventLike>(
  event: T,
): T {
  return sentryBeforeSend(event);
}

export function sentryBeforeBreadcrumb<T extends SentryBreadcrumbLike>(
  breadcrumb: T,
): T {
  const next: T = {
    ...breadcrumb,
    data: breadcrumb.data ? { ...breadcrumb.data } : breadcrumb.data,
  };
  if (
    typeof next.message === "string" &&
    /PrismaClient|Invalid prisma\./i.test(next.message)
  ) {
    next.message = "PrismaOrDbError";
  }
  if (next.data) {
    if ("cookies" in next.data) delete next.data.cookies;
    if (next.data.headers && typeof next.data.headers === "object") {
      next.data.headers = scrubHeaders(
        next.data.headers as Record<string, string>,
      );
    }
    if (typeof next.data.url === "string") {
      next.data.url = scrubUrl(next.data.url);
    }
    if (typeof next.data.query_string === "string") {
      const qs = dropSensitiveSearch(next.data.query_string);
      next.data.query_string = qs.startsWith("?") ? qs.slice(1) : qs;
    }
    if ("body" in next.data) {
      const body = scrubRequestBody(next.data.body);
      if (body === undefined) delete next.data.body;
      else next.data.body = body;
    }
    if ("data" in next.data) {
      const nested = scrubRequestBody(next.data.data);
      if (nested === undefined) delete next.data.data;
      else next.data.data = nested;
    }
  }
  return next;
}

/** Unlabeled JWT / bearer / prefix tokens in free-form log lines. */
export function redactTokenLikeInText(value: string): string {
  return value
    .replace(JWT_IN_TEXT_RE, "[redacted]")
    .replace(PREFIX_TOKEN_IN_TEXT_RE, "[redacted]")
    .replace(BEARER_IN_TEXT_RE, "Bearer [redacted]")
    .replace(HEX_TOKEN_IN_TEXT_RE, "[redacted]");
}
