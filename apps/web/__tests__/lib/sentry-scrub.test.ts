import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  containsEmail,
  isTokenLikeSegment,
  redactEmailsInText,
  redactTokenLikeInText,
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

describe("P14 residual-4", () => {
  const jwt =
    "eyJhbGciOiJIUzI1NiJ9.eyJlbWFpbCI6InBhdEBleGFtcGxlLmNvbSJ9.signature";

  it("redacts JWT and email in long synthetic inputs without truncation leaks", () => {
    const pad = "z".repeat(50_000);
    const hay = `${pad} ${jwt} ${EMAIL} ${pad}`;
    const out = redactTokenLikeInText(redactEmailsInText(hay));
    expect(out).not.toContain(jwt);
    expect(out).not.toContain(EMAIL);
    expect(out.startsWith(pad)).toBe(true);
    expect(out.endsWith(pad)).toBe(true);
    expect(isTokenLikeSegment(`a.${"b".repeat(40_000)}`)).toBe(false);
    expect(containsEmail("a".repeat(40_000))).toBe(false);
    expect(containsEmail(`${pad}${EMAIL}${pad}`)).toBe(true);
  });

  it("scrubs token-like segments in lowercase, trailing-text, and bare-path transaction names", () => {
    expect(
      sentryBeforeSendTransaction({ transaction: `get /reset/${jwt}` })
        .transaction,
    ).toBe("get /reset/[redacted]");
    expect(
      sentryBeforeSendTransaction({
        transaction: `GET /reset/${jwt} with extra`,
      }).transaction,
    ).toBe("GET /reset/[redacted] with extra");
    expect(
      sentryBeforeSendTransaction({ transaction: `reset/${jwt}` }).transaction,
    ).toBe("reset/[redacted]");
    expect(
      sentryBeforeSendTransaction({ transaction: "GET /api/users/[id]" })
        .transaction,
    ).toBe("GET /api/users/[id]");
  });

  it("scrubs unlabeled token-like strings in contexts.trace without wiping hex ids", () => {
    const traceId = "a".repeat(32);
    const event = sentryBeforeSend({
      contexts: {
        trace: {
          trace_id: traceId,
          op: "http.server",
          extra: `reset ${jwt}`,
        },
      },
    });
    expect((event.contexts?.trace as { trace_id?: string }).trace_id).toBe(
      traceId,
    );
    expect(JSON.stringify(event.contexts?.trace)).not.toContain(jwt);
    expect(JSON.stringify(event.contexts?.trace)).toContain("[redacted]");
  });

  it("scrubs connection-error text and arguments on console breadcrumbs", () => {
    const crumb = sentryBeforeBreadcrumb({
      category: "console",
      message: "connect ECONNRESET 10.1.2.3:5432",
      data: {
        arguments: [
          "connect ECONNRESET 10.1.2.3:5432",
          `login ${EMAIL} ${TOKEN}`,
        ],
      },
    });
    expect(crumb.message).toBe("ECONNRESET");
    expect(crumb.data?.arguments?.[0]).toBe("ECONNRESET");
    expect(String(crumb.data?.arguments?.[1])).not.toContain(EMAIL);
    expect(String(crumb.data?.arguments?.[1])).not.toContain(TOKEN);
    const dumped = JSON.stringify(crumb);
    expect(dumped).not.toContain("10.1.2.3");
    assertNoLeak(dumped);
  });

  it("does not collapse ERROR loading config at 10:30 to ERROR", () => {
    const event = sentryBeforeSend({
      exception: {
        values: [{ type: "Error", value: "ERROR loading config at 10:30" }],
      },
    });
    expect(event.exception?.values?.[0]?.value).toBe(
      "ERROR loading config at 10:30",
    );
  });
});

describe("P14 residual-4 RETURN (old #762 vs new)", () => {
  const jwt =
    "eyJhbGciOiJIUzI1NiJ9.eyJlbWFpbCI6InBhdEBleGFtcGxlLmNvbSJ9.signature";
  const dotted = "n0tEyJheader.payloadPart.signaturePart";
  const opaque = "n0tPrefixOpaqueValue_XYZ-return7";

  it("1. scrubs query strings and fragments on relative transaction names", () => {
    const txn = sentryBeforeSendTransaction({
      transaction: `reset/${jwt}?token=${TOKEN}&email=${EMAIL}#access_token=${TOKEN}`,
    });
    expect(String(txn.transaction)).toContain("[redacted]");
    expect(String(txn.transaction)).not.toContain(jwt);
    expect(String(txn.transaction)).not.toContain(TOKEN);
    expect(String(txn.transaction)).not.toContain(EMAIL);
    expect(String(txn.transaction)).not.toContain("access_token");
    assertNoLeak(JSON.stringify(txn));
  });

  it("2. redacts three-part dotted tokens that do not start with eyJ", () => {
    expect(isTokenLikeSegment(dotted)).toBe(true);
    expect(isTokenLikeSegment("not-a-token")).toBe(false);
    const txn = sentryBeforeSendTransaction({
      transaction: `GET /reset/${dotted}`,
    });
    expect(txn.transaction).toBe("GET /reset/[redacted]");
    expect(String(txn.transaction)).not.toContain(dotted);
  });

  it("3. redacts an email followed by a period, and a later email when the string starts with @", () => {
    expect(redactEmailsInText(`${EMAIL}.`)).toBe("[redacted].");
    expect(redactEmailsInText(`@notice later ${EMAIL}`)).toBe(
      "@notice later [redacted]",
    );
    expect(redactEmailsInText(`@skip ${EMAIL} and ${EMAIL}.`)).toBe(
      "@skip [redacted] and [redacted].",
    );
    expect(containsEmail(`@not-an-email ${EMAIL}`)).toBe(true);
  });

  it("4. redacts a JWT followed by a period in free text", () => {
    const out = redactTokenLikeInText(`session ${jwt}.`);
    expect(out).toBe("session [redacted].");
    expect(out).not.toContain(jwt);
  });

  it("5. redacts Bearer after a newline and does not desync on length-changing lowercasing", () => {
    expect(redactTokenLikeInText(`Bearer\n${opaque}`)).toBe(
      "Bearer [redacted]",
    );
    const sharpS = "ß";
    const hay = `${sharpS.repeat(32)} Bearer ${opaque}`;
    const out = redactTokenLikeInText(hay);
    expect(out).not.toContain(opaque);
    expect(out).toContain("Bearer [redacted]");
    expect(out.startsWith(sharpS.repeat(32))).toBe(true);
  });

  it("6. redacts contexts.trace hex and password= outside trace ids", () => {
    const traceId = "a".repeat(32);
    const hexLeak = "ab".repeat(16);
    const event = sentryBeforeSend({
      contexts: {
        trace: {
          trace_id: traceId,
          extra: hexLeak,
          note: `password=${SECRET}`,
        },
      },
    });
    expect((event.contexts?.trace as { trace_id?: string }).trace_id).toBe(
      traceId,
    );
    const dumped = JSON.stringify(event.contexts?.trace);
    expect(dumped).not.toContain(hexLeak);
    expect(dumped).not.toContain(SECRET);
    expect(dumped).not.toMatch(/password\s*=/i);
    expect(dumped).toContain("[redacted]");
  });

  it("7. collapses EPROTO host:port to the errno without collapsing ERROR 10:30", () => {
    const event = sentryBeforeSend({
      exception: {
        values: [
          { type: "Error", value: "EPROTO db.internal:5432" },
          { type: "Error", value: "ERROR loading config at 10:30" },
        ],
      },
    });
    expect(event.exception?.values?.[0]?.value).toBe("EPROTO");
    expect(event.exception?.values?.[1]?.value).toBe(
      "ERROR loading config at 10:30",
    );
    const dumped = JSON.stringify(event);
    expect(dumped).not.toContain("db.internal");
    expect(dumped).not.toContain("5432");
  });

  it("slashless relative names drop query and fragment", () => {
    expect(
      sentryBeforeSendTransaction({ transaction: "cb?password=x" }).transaction,
    ).toBe("cb");
    expect(
      sentryBeforeSendTransaction({ transaction: "cb#access_token=" })
        .transaction,
    ).toBe("cb");
    expect(
      sentryBeforeSendTransaction({ transaction: `page?email=${EMAIL}` })
        .transaction,
    ).toBe("page");
    const dumped = JSON.stringify(
      sentryBeforeSendTransaction({
        transaction: `cb?password=${SECRET}#access_token=${TOKEN}`,
      }),
    );
    expect(dumped).not.toContain("password=");
    expect(dumped).not.toContain("access_token");
    assertNoLeak(dumped);
  });

  it("redacts Bearer after Unicode whitespace (NBSP, em space, U+2028, U+FEFF, thin space)", () => {
    const seps = ["\u00a0", "\u2003", "\u2028", "\ufeff", "\u2009"];
    for (const sep of seps) {
      const out = redactTokenLikeInText(`Bearer${sep}${opaque}`);
      expect(out).toBe("Bearer [redacted]");
      expect(out).not.toContain(opaque);
    }
  });

  it("does not desync Bearer on length-changing lowercase (ß, İ)", () => {
    const hay = `${"ß".repeat(24)}${"İ".repeat(12)} Bearer ${opaque}`;
    const out = redactTokenLikeInText(hay);
    expect(out).not.toContain(opaque);
    expect(out).toContain("Bearer [redacted]");
    expect(out.startsWith("ß".repeat(24))).toBe(true);
  });

  it("redacts oversized JWTs that exceed JWT_PART_MAX instead of keeping them", () => {
    const oversized = `eyJ${"A".repeat(9000)}.payloadPart.signaturePart`;
    const out = redactTokenLikeInText(`pre ${oversized} post`);
    expect(out).not.toContain("eyJ");
    expect(out).not.toContain("payloadPart");
    expect(out).not.toContain("signaturePart");
    expect(out).toBe("pre [redacted] post");
    expect(isTokenLikeSegment(oversized)).toBe(true);
  });

  it("redacts emails whose local part exceeds 256 or domain exceeds 253", () => {
    const longLocal = `${"a".repeat(300)}@example.com`;
    const localOut = redactEmailsInText(`hi ${longLocal} z`);
    expect(localOut).not.toContain("@example.com");
    expect(localOut).not.toContain("example.com");
    expect(localOut).toBe("hi [redacted] z");
    const longDomain = `user@${"b".repeat(260)}.com`;
    const domainOut = redactEmailsInText(`hi ${longDomain} z`);
    expect(domainOut).not.toContain("user@");
    expect(domainOut).not.toContain(".com");
    expect(domainOut).toBe("hi [redacted] z");
  });

  it("skips ERROR then the next errno, and drops host on ERROR db.internal:5432", () => {
    const event = sentryBeforeSend({
      exception: {
        values: [
          { type: "Error", value: "ERROR db.internal:5432" },
          { type: "Error", value: "ERROR EPROTO db.internal:5432" },
          { type: "Error", value: "ERROR loading config at 10:30" },
        ],
      },
    });
    expect(event.exception?.values?.[0]?.value).toBe("ERROR");
    expect(event.exception?.values?.[1]?.value).toBe("EPROTO");
    expect(event.exception?.values?.[2]?.value).toBe(
      "ERROR loading config at 10:30",
    );
    const dumped = JSON.stringify(event);
    expect(dumped).not.toContain("db.internal");
  });

  it("JWT and email matchers stay linear at 64k and 128k with no truncation leak", () => {
    for (const n of [64_000, 128_000]) {
      const pad = "z".repeat(n);
      const hay = `${pad} ${jwt} ${EMAIL} ${pad}`;
      const t0 = Date.now();
      const out = redactTokenLikeInText(redactEmailsInText(hay));
      const dt = Date.now() - t0;
      expect(out).not.toContain(jwt);
      expect(out).not.toContain(EMAIL);
      expect(out.startsWith(pad)).toBe(true);
      expect(out.endsWith(pad)).toBe(true);
      expect(out.includes("[redacted]")).toBe(true);
      expect(dt).toBeLessThan(3000);
      const adv = `${"@".repeat(n)}eyJ${"a.".repeat(Math.floor(n / 8))}${EMAIL}`;
      const t1 = Date.now();
      const advOut = redactTokenLikeInText(redactEmailsInText(adv));
      expect(Date.now() - t1).toBeLessThan(3000);
      expect(advOut).not.toContain(EMAIL);
      expect(advOut.length).toBeGreaterThan(n);
    }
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
