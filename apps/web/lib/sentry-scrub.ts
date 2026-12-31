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

const TOKEN_PREFIXES = ["tok_", "sk_", "pk_", "rk_", "whsec_"] as const;

function isAsciiWordChar(c: string): boolean {
  const code = c.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    c === "_"
  );
}

function isB64UrlChar(c: string): boolean {
  return isAsciiWordChar(c) || c === "-";
}

function isPrefixBodyChar(c: string): boolean {
  return isB64UrlChar(c) || c === ".";
}

function isHexChar(c: string): boolean {
  const code = c.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 70) ||
    (code >= 97 && code <= 102)
  );
}

function isEmailLocalChar(c: string): boolean {
  return isAsciiWordChar(c) || c === "." || c === "%" || c === "+" || c === "-";
}

function isEmailDomainChar(c: string): boolean {
  return isAsciiWordChar(c) || c === "." || c === "-";
}

function allChars(
  s: string,
  pred: (c: string) => boolean,
  start: number,
  end: number,
): boolean {
  if (end <= start) return false;
  for (let i = start; i < end; i++) {
    if (!pred(s[i]!)) return false;
  }
  return true;
}

function isJwtString(s: string): boolean {
  if (s.length < 10 || !s.startsWith("eyJ")) return false;
  const d1 = s.indexOf(".", 3);
  if (d1 < 4) return false;
  const d2 = s.indexOf(".", d1 + 1);
  if (d2 < 0 || d2 === d1 + 1 || d2 === s.length - 1) return false;
  if (s.indexOf(".", d2 + 1) !== -1) return false;
  return (
    allChars(s, isB64UrlChar, 0, d1) &&
    allChars(s, isB64UrlChar, d1 + 1, d2) &&
    allChars(s, isB64UrlChar, d2 + 1, s.length)
  );
}

function isPrefixTokenString(s: string): boolean {
  if (
    s.startsWith("eyJ") &&
    s.length >= 11 &&
    allChars(s, isPrefixBodyChar, 0, s.length)
  ) {
    return true;
  }
  for (const prefix of TOKEN_PREFIXES) {
    if (
      s.startsWith(prefix) &&
      s.length >= prefix.length + 8 &&
      allChars(s, isPrefixBodyChar, 0, s.length)
    ) {
      return true;
    }
  }
  return false;
}

function isHexTokenString(s: string): boolean {
  return s.length >= 32 && allChars(s, isHexChar, 0, s.length);
}

export function isTokenLikeSegment(s: string): boolean {
  return isPrefixTokenString(s) || isHexTokenString(s) || isJwtString(s);
}

function nextEmailRange(
  s: string,
  from: number,
): { start: number; end: number } | null {
  let i = from;
  while (i < s.length) {
    const at = s.indexOf("@", i);
    if (at <= 0) return null;
    let start = at - 1;
    if (!isEmailLocalChar(s[start]!)) {
      i = at + 1;
      continue;
    }
    while (start > 0 && isEmailLocalChar(s[start - 1]!)) start--;
    let j = at + 1;
    let lastDot = -1;
    while (j < s.length && isEmailDomainChar(s[j]!)) {
      if (s[j] === ".") lastDot = j;
      j++;
    }
    const tldLen = lastDot === -1 ? 0 : j - lastDot - 1;
    if (
      lastDot > at + 1 &&
      tldLen >= 2 &&
      allChars(
        s,
        (c) => {
          const code = c.charCodeAt(0);
          return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
        },
        lastDot + 1,
        j,
      )
    ) {
      return { start, end: j };
    }
    i = at + 1;
  }
  return null;
}

export function containsEmail(s: string): boolean {
  return nextEmailRange(s, 0) !== null;
}

export function redactEmailsInText(s: string): string {
  let out = "";
  let i = 0;
  while (i < s.length) {
    const range = nextEmailRange(s, i);
    if (!range) return out + s.slice(i);
    out += s.slice(i, range.start) + "[redacted]";
    i = range.end;
  }
  return out;
}

function consumeJwt(s: string, start: number): number {
  if (start > 0 && isAsciiWordChar(s[start - 1]!)) return -1;
  let i = start;
  let dots = 0;
  let partLen = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (c === ".") {
      if (partLen === 0) return -1;
      dots += 1;
      if (dots > 2) break;
      partLen = 0;
      i += 1;
      continue;
    }
    if (!isB64UrlChar(c)) break;
    partLen += 1;
    i += 1;
  }
  if (
    dots === 2 &&
    partLen > 0 &&
    (i === s.length || !isAsciiWordChar(s[i]!))
  ) {
    return i;
  }
  return -1;
}

function redactJwtInText(s: string): string {
  let out = "";
  let i = 0;
  while (i < s.length) {
    const start = s.indexOf("eyJ", i);
    if (start === -1) return out + s.slice(i);
    const end = consumeJwt(s, start);
    if (end > start) {
      out += s.slice(i, start) + "[redacted]";
      i = end;
    } else {
      out += s.slice(i, start + 3);
      i = start + 3;
    }
  }
  return out;
}

function redactPrefixTokensInText(s: string): string {
  let out = "";
  let i = 0;
  while (i < s.length) {
    let hit = -1;
    let prefixLen = 0;
    for (const prefix of TOKEN_PREFIXES) {
      const at = s.indexOf(prefix, i);
      if (at === -1) continue;
      if (hit === -1 || at < hit) {
        hit = at;
        prefixLen = prefix.length;
      }
    }
    if (hit === -1) return out + s.slice(i);
    if (hit > 0 && isAsciiWordChar(s[hit - 1]!)) {
      out += s.slice(i, hit + prefixLen);
      i = hit + prefixLen;
      continue;
    }
    let j = hit + prefixLen;
    while (j < s.length && isPrefixBodyChar(s[j]!)) j += 1;
    if (
      j - hit >= prefixLen + 8 &&
      (j === s.length || !isAsciiWordChar(s[j]!))
    ) {
      out += s.slice(i, hit) + "[redacted]";
      i = j;
    } else {
      out += s.slice(i, hit + prefixLen);
      i = hit + prefixLen;
    }
  }
  return out;
}

function redactBearerInText(s: string): string {
  let out = "";
  let i = 0;
  const lower = s.toLowerCase();
  while (i < s.length) {
    const at = lower.indexOf("bearer", i);
    if (at === -1) return out + s.slice(i);
    const beforeOk = at === 0 || !isAsciiWordChar(s[at - 1]!);
    if (!beforeOk) {
      out += s.slice(i, at + 6);
      i = at + 6;
      continue;
    }
    let j = at + 6;
    if (j >= s.length || (s[j] !== " " && s[j] !== "\t")) {
      out += s.slice(i, at + 6);
      i = at + 6;
      continue;
    }
    while (j < s.length && (s[j] === " " || s[j] === "\t")) j += 1;
    const tokenStart = j;
    while (j < s.length && s[j] !== " " && s[j] !== "\t" && s[j] !== "\n") {
      j += 1;
    }
    if (j > tokenStart) {
      out += s.slice(i, at) + "Bearer [redacted]";
      i = j;
    } else {
      out += s.slice(i, at + 6);
      i = at + 6;
    }
  }
  return out;
}

function redactHexTokensInText(s: string): string {
  let out = "";
  let i = 0;
  while (i < s.length) {
    if (!isHexChar(s[i]!)) {
      out += s[i];
      i += 1;
      continue;
    }
    if (i > 0 && isAsciiWordChar(s[i - 1]!)) {
      out += s[i];
      i += 1;
      continue;
    }
    let j = i;
    while (j < s.length && isHexChar(s[j]!)) j += 1;
    if (j - i >= 32 && (j === s.length || !isAsciiWordChar(s[j]!))) {
      out += "[redacted]";
    } else {
      out += s.slice(i, j);
    }
    i = j;
  }
  return out;
}

type TokenRedactOpts = { hex?: boolean };

const SENSITIVE_FRAGMENT =
  /token|secret|email|password|pass|auth|session|key|apikey/i;

const METHOD_ROUTE_RE = /^([A-Za-z]{3,10})\s+(\/\S+)(?:\s+([\s\S]*))?$/;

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
  return containsEmail(value) || isTokenLikeSegment(value);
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
      isTokenLikeSegment(decodePathSegment(seg)) ? "[redacted]" : seg,
    )
    .join("/");
}

function scrubFragment(hash: string): string {
  if (!hash) return "";
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return "";
  if (isTokenLikeSegment(raw) || SENSITIVE_FRAGMENT.test(raw)) {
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

function scrubPathTokensInText(text: string): string {
  return text
    .split("/")
    .map((part) => {
      const q = part.indexOf("?");
      const h = part.indexOf("#");
      let cut = -1;
      if (q >= 0 && h >= 0) cut = Math.min(q, h);
      else if (q >= 0) cut = q;
      else if (h >= 0) cut = h;
      const seg = cut >= 0 ? part.slice(0, cut) : part;
      const suffix = cut >= 0 ? part.slice(cut) : "";
      try {
        if (isTokenLikeSegment(decodePathSegment(seg))) {
          return `[redacted]${suffix}`;
        }
      } catch {
        return `[redacted]${suffix}`;
      }
      return part;
    })
    .join("/");
}

/** Transaction names are often `GET /path`, not absolute URLs. */
export function scrubTransactionName(name: string): string {
  try {
    if (/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(name)) {
      return scrubUrl(name);
    }
    const methodRoute = name.match(METHOD_ROUTE_RE);
    if (methodRoute) {
      const scrubbed = scrubHttpRoute(methodRoute[2]);
      const trailing = methodRoute[3] ? ` ${methodRoute[3]}` : "";
      const out =
        scrubbed === "[redacted]"
          ? `[redacted]${trailing}`
          : `${methodRoute[1]} ${scrubbed}${trailing}`;
      return redactTokenLikeInText(out);
    }
    if (name.startsWith("/") || name.includes("/")) {
      return redactTokenLikeInText(scrubPathTokensInText(name));
    }
    return redactTokenLikeInText(name);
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
  const syscall = value.match(
    /\b(?:connect|read|write|getaddrinfo)\s+(E[A-Z0-9_]+)\b/,
  );
  if (syscall) return syscall[1];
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
    if (containsEmail(value) || isTokenLikeSegment(value)) {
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

function scrubTraceContext(value: unknown, depth: number): unknown {
  if (depth > BODY_MAX_DEPTH) return "[redacted]";
  if (value == null) return value;
  if (typeof value === "string") {
    return redactTokenLikeInText(redactEmailsInText(value), { hex: false });
  }
  if (Array.isArray(value)) {
    return value.map((v) => scrubTraceContext(v, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = isSensitiveQueryKey(k)
        ? "[redacted]"
        : scrubTraceContext(v, depth + 1);
    }
    return out;
  }
  return value;
}

function scrubContexts(
  contexts: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!contexts) return contexts;
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(contexts)) {
    if (!CONTEXT_ALLOWLIST.has(key)) continue;
    next[key] =
      key === "trace" ? scrubTraceContext(value, 0) : scrubUnknown(value, 0);
  }
  return next;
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
  const isConsole =
    next.category === "console" ||
    (next.data != null && Array.isArray(next.data.arguments));
  if (typeof next.message === "string" && next.message !== "PrismaOrDbError") {
    const conn = connectionCodeFromValue(next.message);
    if (conn) next.message = conn;
    else if (isConsole) {
      next.message = redactTokenLikeInText(redactEmailsInText(next.message));
    }
  }
  if (isConsole && next.data && Array.isArray(next.data.arguments)) {
    next.data.arguments = next.data.arguments.map((arg) => {
      if (typeof arg !== "string") return arg;
      const conn = connectionCodeFromValue(arg);
      if (conn) return conn;
      return redactTokenLikeInText(redactEmailsInText(arg));
    });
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
export function redactTokenLikeInText(
  value: string,
  opts: TokenRedactOpts = {},
): string {
  let out = redactJwtInText(value);
  out = redactPrefixTokensInText(out);
  out = redactBearerInText(out);
  if (opts.hex !== false) out = redactHexTokensInText(out);
  return out;
}
