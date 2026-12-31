import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  sentryBeforeBreadcrumb,
  sentryBeforeSend,
  sentryBeforeSendTransaction,
} from "@/lib/sentry-scrub";

const EMAIL = "pat@example.com";
const TOKEN = "tok_live_leaky";
const API_KEY = "sk_test_leaky";
const SECRET = "super-secret-value";
const COOKIE = `session=${TOKEN}; email=${EMAIL}`;
const AUTH = `Bearer ${TOKEN}`;
const PRISMA_MSG = `Invalid prisma.user.findUnique() invocation for ${EMAIL} where:{email:'${EMAIL}'}`;

function assertNoLeak(dumped: string) {
  expect(dumped).not.toContain(EMAIL);
  expect(dumped).not.toContain(TOKEN);
  expect(dumped).not.toContain(API_KEY);
  expect(dumped).not.toContain(SECRET);
  expect(dumped).not.toContain(COOKIE);
  expect(dumped).not.toContain(AUTH);
  expect(dumped).not.toContain("findUnique");
  expect(dumped).not.toMatch(/pat@example\.com/i);
}

describe("sentryBeforeSend", () => {
  it("drops cookies, auth headers, sensitive query keys, and Prisma messages", () => {
    const event = sentryBeforeSend({
      request: {
        cookies: COOKIE,
        headers: {
          Authorization: AUTH,
          Cookie: COOKIE,
          "X-Api-Key": API_KEY,
          "Content-Type": "application/json",
        },
        query_string: `token=${TOKEN}&key=${API_KEY}&secret=${SECRET}&email=${EMAIL}&ok=1`,
        url: `https://www.kosedge.com/api?token=${TOKEN}&email=${EMAIL}&ok=1`,
      },
      exception: {
        values: [
          {
            type: "PrismaClientKnownRequestError",
            value: PRISMA_MSG,
          },
        ],
      },
    });

    expect(event.request).not.toHaveProperty("cookies");
    expect(event.request?.headers).not.toHaveProperty("Authorization");
    expect(event.request?.headers).not.toHaveProperty("Cookie");
    expect(event.request?.headers).not.toHaveProperty("X-Api-Key");
    expect(event.request?.headers?.["Content-Type"]).toBe("application/json");
    expect(String(event.request?.query_string)).toBe("ok=1");
    expect(event.request?.url).toBe("https://www.kosedge.com/api?ok=1");
    expect(event.exception?.values?.[0]?.value).toBe(
      "PrismaClientKnownRequestError",
    );
    assertNoLeak(JSON.stringify(event));
  });

  it("scrubs apikey/password/pass/auth/session query, token paths, fragments, bodies, extras, contexts", () => {
    const jwt =
      "eyJhbGciOiJIUzI1NiJ9.eyJlbWFpbCI6InBhdEBleGFtcGxlLmNvbSJ9.signature";
    const event = sentryBeforeSend({
      request: {
        url: `https://www.kosedge.com/reset/${jwt}#access_token=${TOKEN}`,
        query_string: `apikey=${API_KEY}&api_key=${API_KEY}&password=${SECRET}&pass=${SECRET}&auth=${TOKEN}&session=${TOKEN}&ok=1`,
        data: {
          email: EMAIL,
          password: SECRET,
          nested: { token: TOKEN, note: "ok" },
        },
      },
      extra: {
        surface: "api",
        password: SECRET,
        raw: `login ${EMAIL}`,
      },
      contexts: {
        os: { name: "linux" },
        user: { email: EMAIL, token: TOKEN },
      },
    });
    expect(String(event.request?.url)).toContain("[redacted]");
    expect(String(event.request?.url)).not.toContain(jwt);
    expect(String(event.request?.url)).not.toContain("access_token");
    expect(String(event.request?.query_string)).toBe("ok=1");
    expect(event.request).not.toHaveProperty("data");
    expect(event.extra).toEqual({ surface: "api" });
    expect(event.contexts).toEqual({ os: { name: "linux" } });
    assertNoLeak(JSON.stringify(event));
  });
});

describe("sentryBeforeSendTransaction", () => {
  it("applies the same scrubbing as beforeSend", () => {
    const txn = sentryBeforeSendTransaction({
      transaction: `https://www.kosedge.com/callback?token=${TOKEN}&email=${EMAIL}`,
      request: {
        url: `https://www.kosedge.com/session/${TOKEN}`,
        data: { password: SECRET },
      },
      extra: { leak: SECRET, surface: "web" },
    });
    expect(String(txn.transaction)).not.toContain(TOKEN);
    expect(String(txn.transaction)).not.toContain(EMAIL);
    expect(String(txn.request?.url)).toContain("[redacted]");
    expect(txn.request).not.toHaveProperty("data");
    expect(txn.extra).toEqual({ surface: "web" });
    assertNoLeak(JSON.stringify(txn));
  });
});

describe("sentryBeforeBreadcrumb", () => {
  it("drops cookies, auth headers, sensitive query strings, and Prisma messages", () => {
    const crumb = sentryBeforeBreadcrumb({
      type: "http",
      category: "fetch",
      message: PRISMA_MSG,
      data: {
        cookies: COOKIE,
        headers: { Authorization: AUTH, Cookie: COOKIE },
        url: `https://www.kosedge.com/pro?token=${TOKEN}&email=${EMAIL}`,
        query_string: `secret=${SECRET}&ok=1`,
      },
    });
    expect(crumb.message).toBe("PrismaOrDbError");
    expect(crumb.data).not.toHaveProperty("cookies");
    expect(crumb.data?.headers).not.toHaveProperty("Authorization");
    expect(crumb.data?.headers).not.toHaveProperty("Cookie");
    expect(String(crumb.data?.url)).not.toContain("token=");
    expect(String(crumb.data?.url)).not.toContain("email=");
    expect(String(crumb.data?.query_string)).toBe("ok=1");
    assertNoLeak(JSON.stringify(crumb));
  });
});

describe("P14 residual-3", () => {
  it("path-scrubs non-URL transaction names such as GET /reset/<jwt>", () => {
    const jwt =
      "eyJhbGciOiJIUzI1NiJ9.eyJlbWFpbCI6InBhdEBleGFtcGxlLmNvbSJ9.signature";
    const event = sentryBeforeSendTransaction({
      transaction: `GET /reset/${jwt}?token=${TOKEN}`,
    });
    expect(event.transaction).toBe("GET /reset/[redacted]");
    expect(String(event.transaction)).not.toContain(jwt);
    assertNoLeak(JSON.stringify(event));
  });

  it("drops sensitive values when query_string is an array of pairs", () => {
    const event = sentryBeforeSend({
      request: {
        query_string: [
          ["ok", "1"],
          ["token", TOKEN],
          ["q", EMAIL],
          ["ref", TOKEN],
          ["apikey", API_KEY],
          ["pass", SECRET],
        ],
      },
    });
    expect(event.request?.query_string).toEqual([["ok", "1"]]);
    assertNoLeak(JSON.stringify(event));
  });

  it("reduces connection-error exception values to the code", () => {
    const event = sentryBeforeSend({
      exception: {
        values: [
          {
            type: "Error",
            value: "connect ECONNRESET 10.1.2.3:5432",
          },
          {
            type: "Error",
            value: "write EPIPE unix /tmp/postgres.sock",
          },
          {
            type: "Error",
            value: "getaddrinfo EAI_AGAIN db.internal.example",
          },
          {
            type: "Error",
            value: "connect EHOSTUNREACH 192.0.2.1:443",
          },
        ],
      },
    });
    expect(event.exception?.values?.map((v) => v.value)).toEqual([
      "ECONNRESET",
      "EPIPE",
      "EAI_AGAIN",
      "EHOSTUNREACH",
    ]);
    const dumped = JSON.stringify(event);
    expect(dumped).not.toContain("10.1.2.3");
    expect(dumped).not.toContain("db.internal.example");
    expect(dumped).not.toContain("192.0.2.1");
    expect(dumped).not.toContain("/tmp/postgres.sock");
  });

  it("drops request bodies that are not on the allowlist", () => {
    const event = sentryBeforeSend({
      request: {
        data: {
          email: EMAIL,
          password: SECRET,
          nested: { token: TOKEN, note: "ok" },
        },
      },
    });
    expect(event.request).not.toHaveProperty("data");
    assertNoLeak(JSON.stringify(event));
  });

  it("redacts the whole URL and keeps the event on a malformed percent-escape", () => {
    const bad = `https://www.kosedge.com/reset/%E0%A4%A?token=${TOKEN}`;
    expect(() =>
      sentryBeforeSend({
        request: { url: bad, query_string: "ok=1" },
        extra: { surface: "api" },
      }),
    ).not.toThrow();
    const event = sentryBeforeSend({
      request: { url: bad },
      extra: { surface: "api" },
    });
    expect(event.request?.url).toBe("[redacted]");
    expect(event.extra).toEqual({ surface: "api" });
    assertNoLeak(JSON.stringify(event));
  });
});

describe("Sentry config wiring", () => {
  it.each([
    "sentry.client.config.ts",
    "sentry.server.config.ts",
    "sentry.edge.config.ts",
  ])("%s uses the scrubber hooks and stays inert without DSN", (file) => {
    const src = readFileSync(path.join(process.cwd(), file), "utf8");
    expect(src).toContain("sentryRuntimeHooks");
    expect(src).toContain("sentryDsnFromEnv");
    expect(src).toContain("NEXT_PUBLIC_SENTRY_DSN");
    expect(src).toContain("if (dsn)");
    expect(src).not.toMatch(/dsn:\s*["'`]/);
    expect(src).not.toContain("SENTRY_AUTH_TOKEN");
  });
});
