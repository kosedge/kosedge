import { afterEach, describe, expect, it } from "vitest";
import { authorizeCron } from "@/lib/auth/cron-secret";

const SYNTHETIC = "test-synthetic-cron-secret-not-real";

function req(authorization?: string): Request {
  const headers = new Headers();
  if (authorization) headers.set("authorization", authorization);
  return new Request("http://localhost/api/cron/warm-page-data", { headers });
}

describe("cron secret fail-closed (preview isolation)", () => {
  const prevCron = process.env.CRON_SECRET;
  const prevNode = process.env.NODE_ENV;

  afterEach(() => {
    if (prevCron === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prevCron;
    process.env.NODE_ENV = prevNode;
  });

  it("rejects wrong and missing bearer when configured", () => {
    process.env.CRON_SECRET = SYNTHETIC;
    expect(authorizeCron(req())).toBe(false);
    expect(authorizeCron(req("Bearer wrong"))).toBe(false);
    expect(authorizeCron(req(`Bearer ${SYNTHETIC}`))).toBe(true);
  });

  it("fails closed in production when CRON_SECRET is unset", () => {
    delete process.env.CRON_SECRET;
    process.env.NODE_ENV = "production";
    expect(authorizeCron(req())).toBe(false);
  });

  it("allows local when CRON_SECRET is unset and not production", () => {
    delete process.env.CRON_SECRET;
    process.env.NODE_ENV = "test";
    expect(authorizeCron(req())).toBe(true);
  });
});
