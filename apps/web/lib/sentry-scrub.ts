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

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

const TOKEN_LIKE_SEGMENT =
  /^(?:tok_|sk_|pk_|rk_|whsec_|eyJ)[A-Za-z0-9._-]{8,}$|^[A-Fa-f0-9]{32,}$|^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

const SENSITIVE_FRAGMENT =
  /token|secret|email|password|pass|auth|session|key|apikey/i;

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

function dropSensitiveSearch(search: string): string {
  const trimmed = search.startsWith("?") ? search.slice(1) : search;
  if (!trimmed) return "";
  try {
    const params = new URLSearchParams(trimmed);
    const kept = new URLSearchParams();
    params.forEach((value, key) => {
      if (isSensitiveQueryKey(key)) return;
      if (EMAIL_RE.test(value) || TOKEN_LIKE_SEGMENT.test(value)) return;
      kept.append(key, value);
    });
    const next = kept.toString();
    return next ? `?${next}` : "";
  } catch {
    if (SENSITIVE_FRAGMENT.test(trimmed)) return "";
    return search.startsWith("?") ? search : `?${search}`;
  }
}

function scrubPathname(pathname: string): string {
  return pathname
    .split("/")
    .map((seg) =>
      TOKEN_LIKE_SEGMENT.test(decodeURIComponent(seg)) ? "[redacted]" : seg,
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

export function scrubUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.search = dropSensitiveSearch(parsed.search).replace(/^\?/, "");
    parsed.pathname = scrubPathname(parsed.pathname);
    parsed.hash = scrubFragment(parsed.hash).replace(/^#/, "");
    return parsed.toString();
  } catch {
    const hashIdx = url.indexOf("#");
    const q = url.indexOf("?");
    let base = url;
    let search = "";
    let hash = "";
    if (hashIdx !== -1) {
      hash = url.slice(hashIdx);
      base = url.slice(0, hashIdx);
    }
    const qRel = base.indexOf("?");
    if (qRel !== -1 || q !== -1) {
      const cut = qRel !== -1 ? qRel : q;
      search = dropSensitiveSearch(base.slice(cut));
      base = base.slice(0, cut);
    }
    const pathCut = base.indexOf("://");
    if (pathCut !== -1) {
      const afterHost = base.indexOf("/", pathCut + 3);
      if (afterHost !== -1) {
        base = base.slice(0, afterHost) + scrubPathname(base.slice(afterHost));
      }
    }
    return `${base}${search}${scrubFragment(hash)}`;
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
    return query.filter(([key]) => !isSensitiveQueryKey(key));
  }
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (isSensitiveQueryKey(key)) continue;
    if (EMAIL_RE.test(value) || TOKEN_LIKE_SEGMENT.test(value)) continue;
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

function scrubException(ex: SentryExceptionLike): SentryExceptionLike {
  if (!isPrismaException(ex)) return ex;
  return {
    ...ex,
    value:
      ex.type && PRISMA_EXCEPTION_TYPES.has(ex.type)
        ? ex.type
        : "PrismaOrDbError",
  };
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

function scrubRequest(request: SentryRequestLike): SentryRequestLike {
  const next: SentryRequestLike = { ...request };
  delete next.cookies;
  if (next.headers) next.headers = scrubHeaders(next.headers);
  if (next.query_string !== undefined) {
    next.query_string = scrubQueryString(next.query_string);
  }
  if (typeof next.url === "string") next.url = scrubUrl(next.url);
  if (next.data !== undefined) next.data = scrubUnknown(next.data, 0);
  return next;
}

function scrubExtras(
  extra: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!extra) return extra;
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(extra)) {
    if (!EXTRA_ALLOWLIST.has(key)) continue;
    next[key] = scrubUnknown(value, 0);
  }
  return next;
}

function scrubContexts(
  contexts: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!contexts) return contexts;
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(contexts)) {
    if (!CONTEXT_ALLOWLIST.has(key)) continue;
    next[key] = scrubUnknown(value, 0);
  }
  return next;
}

/**
 * Drop cookies, auth headers, sensitive query/path/fragment/body, extras and
 * contexts not on the allowlist. Replace Prisma exception messages.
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
    next.transaction = scrubUrl(next.transaction);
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
      next.data.body = scrubUnknown(next.data.body, 0);
    }
    if ("data" in next.data) {
      next.data.data = scrubUnknown(next.data.data, 0);
    }
  }
  return next;
}
