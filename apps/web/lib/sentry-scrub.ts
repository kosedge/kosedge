// apps/web/lib/sentry-scrub.ts
// Pure scrubber for Sentry beforeSend / beforeBreadcrumb. No DSN, no env.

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

const SENSITIVE_QUERY_KEY = /token|secret|email|(?:^|[_-])key(?:[_-]|$)|^key$/i;

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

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
};

function isSensitiveQueryKey(key: string): boolean {
  return SENSITIVE_QUERY_KEY.test(key);
}

function dropSensitiveSearch(search: string): string {
  const trimmed = search.startsWith("?") ? search.slice(1) : search;
  if (!trimmed) return "";
  try {
    const params = new URLSearchParams(trimmed);
    const kept = new URLSearchParams();
    params.forEach((value, key) => {
      if (isSensitiveQueryKey(key)) return;
      if (EMAIL_RE.test(value)) return;
      kept.append(key, value);
    });
    const next = kept.toString();
    return next ? `?${next}` : "";
  } catch {
    if (/token|key|secret|email/i.test(trimmed)) return "";
    return search.startsWith("?") ? search : `?${search}`;
  }
}

function scrubUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.search = dropSensitiveSearch(parsed.search).replace(/^\?/, "");
    return parsed.toString();
  } catch {
    const q = url.indexOf("?");
    if (q === -1) return url;
    return `${url.slice(0, q)}${dropSensitiveSearch(url.slice(q))}`;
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
    if (EMAIL_RE.test(value)) continue;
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

function scrubRequest(request: SentryRequestLike): SentryRequestLike {
  const next: SentryRequestLike = { ...request };
  delete next.cookies;
  if (next.headers) next.headers = scrubHeaders(next.headers);
  if (next.query_string !== undefined) {
    next.query_string = scrubQueryString(next.query_string);
  }
  if (typeof next.url === "string") next.url = scrubUrl(next.url);
  return next;
}

/**
 * Drop request cookies, auth headers, and query params whose names contain
 * token/key/secret/email. Replace Prisma exception messages with class names.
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
  return next;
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
  }
  return next;
}
