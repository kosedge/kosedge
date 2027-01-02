import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { Prisma } from "#prisma";
import {
  CONNECTION_LOG_CLASS,
  PRISMA_OR_DB_LOG_CLASS,
  logger,
} from "@/lib/logger";
import { authJsLogger, fieldsForAuthJsLog } from "@/lib/auth/authjs-logger";

const EMAIL = "pat@example.com";
const TOKEN = "tok_live_leaky";
const BODY = `{"email":"${EMAIL}","password":"hunter2"}`;

function assertNoRawBody(dumped: string) {
  expect(dumped).not.toContain(EMAIL);
  expect(dumped).not.toContain("hunter2");
  expect(dumped).not.toContain(BODY);
  expect(dumped).not.toContain("where:{email");
}

describe("fieldsForAuthJsLog", () => {
  it("omits raw Auth.js error bodies (email and request payload)", () => {
    const err = new Error(`CredentialsSignin ${EMAIL} body=${BODY}`);
    err.stack = `Error: CredentialsSignin ${EMAIL}\n    at authorize`;
    const fields = fieldsForAuthJsLog(err);
    expect(fields.class).toBe("AuthJsError");
    expect(fields.name).toBe("Error");
    expect(fields).not.toHaveProperty("message");
    expect(fields).not.toHaveProperty("stack");
    assertNoRawBody(JSON.stringify(fields));
  });

  it("keeps Prisma class/code when a Prisma error is nested as cause", () => {
    const nested = new Prisma.PrismaClientKnownRequestError(
      `Invalid prisma.user.findUnique() invocation for ${EMAIL}`,
      { code: "P2002", clientVersion: "7.4.0" },
    );
    const wrapper = new Error(`AuthError ${EMAIL} ${BODY}`);
    wrapper.cause = nested;
    const fields = fieldsForAuthJsLog(wrapper);
    expect(fields.class).toBe(PRISMA_OR_DB_LOG_CLASS);
    expect(fields.code).toBe("P2002");
    expect(fields).not.toHaveProperty("message");
    assertNoRawBody(JSON.stringify(fields));
  });
});

describe("authJsLogger", () => {
  it("routes error/warn/debug through the redacting logger with no raw bodies", () => {
    const errorSpy = vi.spyOn(logger, "error");
    const warnSpy = vi.spyOn(logger, "warn");
    const debugSpy = vi.spyOn(logger, "debug");

    authJsLogger.error(new Error(`login failed for ${EMAIL} ${BODY}`));
    authJsLogger.warn(`debug-enabled for ${EMAIL} ${BODY}`);
    authJsLogger.debug(`auth details ${EMAIL}`, { email: EMAIL, body: BODY });

    const dumped =
      JSON.stringify(errorSpy.mock.calls) +
      JSON.stringify(warnSpy.mock.calls) +
      JSON.stringify(debugSpy.mock.calls);
    expect(dumped).toContain("AuthJsError");
    expect(dumped).toContain("authjs");
    expect(String(debugSpy.mock.calls[0]?.[1])).toContain("auth details");
    expect(String(debugSpy.mock.calls[0]?.[1])).not.toContain(EMAIL);
    expect(String(warnSpy.mock.calls[0]?.[1])).not.toContain(EMAIL);
    expect(JSON.stringify(debugSpy.mock.calls[0]?.[0])).not.toContain(EMAIL);
    assertNoRawBody(dumped);
    errorSpy.mockRestore();
    warnSpy.mockRestore();
    debugSpy.mockRestore();
  });

  it("redacts unlabeled bearer-like and JWT-like tokens on warn/debug", () => {
    const jwt =
      "eyJhbGciOiJIUzI1NiJ9.eyJlbWFpbCI6InBhdEBleGFtcGxlLmNvbSJ9.signature";
    const warnSpy = vi.spyOn(logger, "warn");
    const debugSpy = vi.spyOn(logger, "debug");
    authJsLogger.warn(`session ${jwt} Bearer ${TOKEN}`);
    authJsLogger.debug(`raw ${TOKEN} ${jwt}`);
    const dumped =
      JSON.stringify(warnSpy.mock.calls) + JSON.stringify(debugSpy.mock.calls);
    expect(dumped).not.toContain(jwt);
    expect(dumped).not.toContain(TOKEN);
    expect(dumped).toContain("[redacted]");
    warnSpy.mockRestore();
    debugSpy.mockRestore();
  });

  it("redacts a plain Bearer token with no other recognizable prefix", () => {
    const opaque = "n0tPrefixOpaqueValue_XYZ-12345678";
    const warnSpy = vi.spyOn(logger, "warn");
    authJsLogger.warn(`Authorization Bearer ${opaque}`);
    const dumped = JSON.stringify(warnSpy.mock.calls);
    expect(dumped).not.toContain(opaque);
    expect(dumped).toContain("Bearer [redacted]");
    warnSpy.mockRestore();
  });

  it("redacts a lowercase bearer token with no other recognizable prefix", () => {
    const opaque = "n0tPrefixOpaqueValue_XYZ-87654321";
    const debugSpy = vi.spyOn(logger, "debug");
    authJsLogger.debug(`authorization bearer ${opaque}`);
    const dumped = JSON.stringify(debugSpy.mock.calls);
    expect(dumped).not.toContain(opaque);
    expect(dumped).toContain("Bearer [redacted]");
    debugSpy.mockRestore();
  });

  it("redacts an email followed by a period and a later email when the line starts with @", () => {
    const warnSpy = vi.spyOn(logger, "warn");
    authJsLogger.warn(`@notice ${EMAIL}. next ${EMAIL}`);
    const dumped = JSON.stringify(warnSpy.mock.calls);
    expect(dumped).not.toContain(EMAIL);
    expect(dumped).toContain("[redacted]");
    warnSpy.mockRestore();
  });

  it("redacts Bearer after Unicode whitespace and length-changing lowercase", () => {
    const opaque = "n0tPrefixOpaqueValue_XYZ-nbsp";
    const debugSpy = vi.spyOn(logger, "debug");
    authJsLogger.debug(`Bearer\u00a0${opaque}`);
    authJsLogger.debug(`${"ß".repeat(16)} Bearer ${opaque}`);
    const dumped = JSON.stringify(debugSpy.mock.calls);
    expect(dumped).not.toContain(opaque);
    expect(dumped).toContain("Bearer [redacted]");
    debugSpy.mockRestore();
  });

  it("redacts oversized JWT and oversize-local emails instead of keeping them", () => {
    const oversized = `eyJ${"A".repeat(9000)}.payloadPart.signaturePart`;
    const longLocal = `${"a".repeat(300)}@example.com`;
    const warnSpy = vi.spyOn(logger, "warn");
    authJsLogger.warn(`session ${oversized} ${longLocal}`);
    const dumped = JSON.stringify(warnSpy.mock.calls);
    expect(dumped).not.toContain("eyJ");
    expect(dumped).not.toContain("payloadPart");
    expect(dumped).not.toContain("@example.com");
    expect(dumped).toContain("[redacted]");
    warnSpy.mockRestore();
  });

  it("redacts a JWT followed by a period and Bearer after a newline", () => {
    const jwt =
      "eyJhbGciOiJIUzI1NiJ9.eyJlbWFpbCI6InBhdEBleGFtcGxlLmNvbSJ9.signature";
    const opaque = "n0tPrefixOpaqueValue_XYZ-authjs";
    const debugSpy = vi.spyOn(logger, "debug");
    authJsLogger.debug(`session ${jwt}.`);
    authJsLogger.debug(`Bearer\n${opaque}`);
    const dumped = JSON.stringify(debugSpy.mock.calls);
    expect(dumped).not.toContain(jwt);
    expect(dumped).not.toContain(opaque);
    expect(dumped).toContain("[redacted]");
    debugSpy.mockRestore();
  });

  it("email and JWT redaction stay linear at 64k and 128k with no truncation leak", () => {
    const jwt =
      "eyJhbGciOiJIUzI1NiJ9.eyJlbWFpbCI6InBhdEBleGFtcGxlLmNvbSJ9.signature";
    for (const n of [64_000, 128_000]) {
      const pad = "z".repeat(n);
      const hay = `${pad} ${EMAIL} ${jwt} ${pad}`;
      const debugSpy = vi.spyOn(logger, "debug");
      const t0 = Date.now();
      authJsLogger.debug(hay);
      const dt = Date.now() - t0;
      const line = String(debugSpy.mock.calls[0]?.[1] ?? "");
      debugSpy.mockRestore();
      expect(line).not.toContain(EMAIL);
      expect(line).not.toContain(jwt);
      expect(line.startsWith(pad)).toBe(true);
      expect(line.endsWith(pad)).toBe(true);
      expect(dt).toBeLessThan(3000);
    }
  });

  it("redacts a nested connection error to code only", () => {
    const nested = Object.assign(
      new Error(
        "connect ECONNREFUSED db.internal.example:5432 postgres://kos:s3cret@db.internal.example:5432/kosedge",
      ),
      { code: "ECONNREFUSED" },
    );
    const wrapper = new Error(`Auth.js ${EMAIL}`);
    wrapper.cause = nested;
    const spy = vi.spyOn(logger, "error");
    authJsLogger.error(wrapper);
    const dumped = JSON.stringify(spy.mock.calls);
    expect(dumped).toContain(CONNECTION_LOG_CLASS);
    expect(dumped).toContain("ECONNREFUSED");
    expect(dumped).not.toContain("db.internal.example");
    expect(dumped).not.toContain("postgres://");
    assertNoRawBody(dumped);
    spy.mockRestore();
  });
});

describe("NextAuth config logger override", () => {
  it("wires authJsLogger on authConfig", () => {
    const src = readFileSync(
      path.join(process.cwd(), "lib/auth/config.ts"),
      "utf8",
    );
    expect(src).toContain("authJsLogger");
    expect(src).toContain("logger: authJsLogger");
  });
});
