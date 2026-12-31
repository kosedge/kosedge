import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getProAccessState = vi.fn();

vi.mock("@/lib/auth/pro", () => ({
  getProAccessState: (...args: unknown[]) => getProAccessState(...args),
}));

const {
  configuredInternalApiSecret,
  gateEntitledOrInternalSecret,
  gateInternalSecret,
  outboundInternalSecretHeaders,
  verifyInternalApiSecret,
} = await import("@/lib/auth/internal-secret");

const SYNTHETIC = "test-synthetic-secret-not-real"; // pragma: allowlist secret

function req(secret?: string): Request {
  const headers = new Headers();
  if (secret !== undefined) headers.set("x-kosedge-secret", secret);
  return new Request("http://localhost/api/edge-board/nba/today", { headers });
}

describe("Gate B internal secret fail-closed", () => {
  const prev = process.env.INTERNAL_API_SECRET;

  beforeEach(() => {
    getProAccessState.mockReset();
    getProAccessState.mockResolvedValue("unauthenticated");
    delete process.env.INTERNAL_API_SECRET;
  });

  afterEach(() => {
    if (prev === undefined) delete process.env.INTERNAL_API_SECRET;
    else process.env.INTERNAL_API_SECRET = prev;
  });

  it("fails closed with 503 when INTERNAL_API_SECRET is unset", () => {
    const result = verifyInternalApiSecret(req(SYNTHETIC));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(503);
      expect(result.error).toContain("not configured");
    }
  });

  it("fails closed with 503 when INTERNAL_API_SECRET is whitespace", () => {
    process.env.INTERNAL_API_SECRET = "   ";
    expect(configuredInternalApiSecret()).toBe("");
    const result = verifyInternalApiSecret(req(SYNTHETIC));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(503);
  });

  it("rejects missing and wrong secrets with 401 when configured", () => {
    process.env.INTERNAL_API_SECRET = SYNTHETIC;
    const missing = verifyInternalApiSecret(req());
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.status).toBe(401);

    const wrong = verifyInternalApiSecret(
      req("wrong-synthetic-secret-not-real"),
    );
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.status).toBe(401);
  });

  it("accepts the matching synthetic secret", () => {
    process.env.INTERNAL_API_SECRET = SYNTHETIC;
    expect(verifyInternalApiSecret(req(SYNTHETIC))).toEqual({ ok: true });
    expect(gateInternalSecret(req(SYNTHETIC))).toBeNull();
  });

  it("today-style gateInternalSecret does not accept Pro without the secret", async () => {
    process.env.INTERNAL_API_SECRET = SYNTHETIC;
    getProAccessState.mockResolvedValue("authorized");
    const denied = gateInternalSecret(req());
    expect(denied).not.toBeNull();
    expect(denied!.status).toBe(401);
  });

  it("assemble gate allows Pro without the secret", async () => {
    delete process.env.INTERNAL_API_SECRET;
    getProAccessState.mockResolvedValue("authorized");
    const denied = await gateEntitledOrInternalSecret(req());
    expect(denied).toBeNull();
  });

  it("assemble gate fail-closes 503 when unset and not Pro", async () => {
    delete process.env.INTERNAL_API_SECRET;
    getProAccessState.mockResolvedValue("unauthenticated");
    const denied = await gateEntitledOrInternalSecret(req());
    expect(denied).not.toBeNull();
    expect(denied!.status).toBe(503);
  });

  it("assemble gate allows a valid internal secret without Pro", async () => {
    process.env.INTERNAL_API_SECRET = SYNTHETIC;
    getProAccessState.mockResolvedValue("unauthenticated");
    const denied = await gateEntitledOrInternalSecret(req(SYNTHETIC));
    expect(denied).toBeNull();
  });

  it("outbound headers fail closed and never send an empty x-kosedge-secret", () => {
    delete process.env.INTERNAL_API_SECRET;
    const unset = outboundInternalSecretHeaders();
    expect(unset.ok).toBe(false);
    if (!unset.ok) expect(unset.error).toContain("not configured");

    process.env.INTERNAL_API_SECRET = "   ";
    const blank = outboundInternalSecretHeaders();
    expect(blank.ok).toBe(false);

    process.env.INTERNAL_API_SECRET = SYNTHETIC;
    const ok = outboundInternalSecretHeaders();
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.headers["x-kosedge-secret"]).toBe(SYNTHETIC);
      expect(ok.headers["x-kosedge-secret"].length).toBeGreaterThan(0);
    }
  });
});
