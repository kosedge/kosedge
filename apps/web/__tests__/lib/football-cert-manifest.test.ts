/**
 * T8 — signed cert manifest. Ephemeral test keys only. No production key.
 * Observed is hashed from the payload; SERVED_ARTIFACT env is ignored.
 */
import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { evaluateNflSubscriberForecastRelease } from "@/lib/cfb-edge-board-public";
import {
  canonicalFootballCertManifestJson,
  loadVerifiedFootballCertBinding,
  observeForecastArtifact,
  sha256CanonicalHex,
  type FootballCertManifest,
} from "@/lib/football-cert-manifest";

const FIXTURE_RUN_ID = "nfl-t8-cert-fixture-not-production";

function mintTestSigner() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const pub = publicKey
    .export({ type: "spki", format: "der" })
    .toString("base64");
  return {
    pub,
    signCanonical(canonical: string) {
      return sign(null, Buffer.from(canonical, "utf8"), privateKey).toString(
        "base64",
      );
    },
  };
}

function validManifest(
  overrides: Partial<FootballCertManifest> = {},
): FootballCertManifest {
  const artifact = {
    runId: FIXTURE_RUN_ID,
    rows: [{ home: "North River Pike" }],
  };
  return {
    runId: FIXTURE_RUN_ID,
    artifactSha256: sha256CanonicalHex(artifact),
    certifiedAt: new Date().toISOString(),
    maxAgeHours: 168,
    signer: "ryan",
    sport: "nfl",
    ...overrides,
  };
}

function setNflCertEnv(args: {
  pub?: string;
  manifest?: FootballCertManifest;
  sig?: string;
}) {
  if (args.pub) process.env.NFL_CERT_SIGNER_PUBKEY = args.pub;
  if (args.manifest) {
    process.env.NFL_CERT_MANIFEST = JSON.stringify(args.manifest);
  }
  if (args.sig) process.env.NFL_CERT_MANIFEST_SIG = args.sig;
}

function signAndSet(
  signer: ReturnType<typeof mintTestSigner>,
  manifest: FootballCertManifest,
) {
  const canonical = canonicalFootballCertManifestJson(manifest);
  setNflCertEnv({
    pub: signer.pub,
    manifest,
    sig: signer.signCanonical(canonical),
  });
}

describe("signed football cert manifest", () => {
  afterEach(() => {
    delete process.env.NFL_CERT_SIGNER_PUBKEY;
    delete process.env.NFL_CERT_MANIFEST;
    delete process.env.NFL_CERT_MANIFEST_SIG;
    delete process.env.NFL_CERT_SERVED_ARTIFACT;
    delete process.env.CFB_CERT_SERVED_ARTIFACT;
    delete process.env.NEXT_PUBLIC_NFL_CERT_SIGNER_PUBKEY;
  });

  it("fails closed when the signer key, manifest, or signature is missing", () => {
    expect(loadVerifiedFootballCertBinding("nfl").reason).toBe(
      "missing_signer_key",
    );
    const { pub, signCanonical } = mintTestSigner();
    const manifest = validManifest();
    const canonical = canonicalFootballCertManifestJson(manifest);
    process.env.NFL_CERT_SIGNER_PUBKEY = pub;
    expect(loadVerifiedFootballCertBinding("nfl").reason).toBe(
      "missing_manifest",
    );
    process.env.NFL_CERT_MANIFEST = JSON.stringify(manifest);
    expect(loadVerifiedFootballCertBinding("nfl").reason).toBe(
      "missing_signature",
    );
    process.env.NFL_CERT_MANIFEST_SIG = signCanonical(canonical);
    expect(loadVerifiedFootballCertBinding("nfl")).toMatchObject({
      ok: true,
      reason: "ok",
    });
  });

  it("rejects a bad signature and does not read NEXT_PUBLIC keys", () => {
    const { pub, signCanonical } = mintTestSigner();
    const other = mintTestSigner();
    const manifest = validManifest();
    const canonical = canonicalFootballCertManifestJson(manifest);
    setNflCertEnv({
      pub,
      manifest,
      sig: other.signCanonical(canonical),
    });
    expect(loadVerifiedFootballCertBinding("nfl").reason).toBe(
      "invalid_signature",
    );
    delete process.env.NFL_CERT_SIGNER_PUBKEY;
    process.env.NEXT_PUBLIC_NFL_CERT_SIGNER_PUBKEY = pub;
    process.env.NFL_CERT_MANIFEST_SIG = signCanonical(canonical);
    expect(loadVerifiedFootballCertBinding("nfl").reason).toBe(
      "missing_signer_key",
    );
  });

  it("rejects sport mismatch and maxAgeHours above 168", () => {
    const signer = mintTestSigner();
    signAndSet(signer, validManifest({ sport: "cfb" }));
    expect(loadVerifiedFootballCertBinding("nfl").reason).toBe(
      "sport_mismatch",
    );
    signAndSet(signer, validManifest({ maxAgeHours: 169 }));
    expect(loadVerifiedFootballCertBinding("nfl").reason).toBe(
      "max_age_hours_exceeded",
    );
  });

  it("ignores SERVED_ARTIFACT env; observed is hashed from the payload", () => {
    const signer = mintTestSigner();
    const payload = {
      runId: FIXTURE_RUN_ID,
      rows: [{ home: "North River Pike" }],
    };
    const other = { runId: FIXTURE_RUN_ID, other: true };
    signAndSet(
      signer,
      validManifest({ artifactSha256: sha256CanonicalHex(payload) }),
    );
    process.env.NFL_CERT_SERVED_ARTIFACT = JSON.stringify(payload);
    const verified = loadVerifiedFootballCertBinding("nfl");
    expect(verified.ok).toBe(true);
    const fromEnvStandIn = evaluateNflSubscriberForecastRelease({
      publicEnabled: true,
      observed: observeForecastArtifact(FIXTURE_RUN_ID, other),
      expected: verified.expected,
    });
    expect(fromEnvStandIn.allowed).toBe(false);
    expect(fromEnvStandIn.reason).toBe("sha256_mismatch");
    const fromPayload = evaluateNflSubscriberForecastRelease({
      publicEnabled: true,
      observed: observeForecastArtifact(FIXTURE_RUN_ID, payload),
      expected: verified.expected,
    });
    expect(fromPayload).toMatchObject({ allowed: true, reason: "ok", cert: 1 });
  });

  it("positive control: valid signed cert + flag paints matching payload", () => {
    const signer = mintTestSigner();
    const served = {
      runId: FIXTURE_RUN_ID,
      rows: [{ home: "North River Pike" }],
    };
    signAndSet(
      signer,
      validManifest({ artifactSha256: sha256CanonicalHex(served) }),
    );
    const verified = loadVerifiedFootballCertBinding("nfl");
    expect(verified.ok).toBe(true);
    const observed = observeForecastArtifact(FIXTURE_RUN_ID, served);
    const decision = evaluateNflSubscriberForecastRelease({
      publicEnabled: true,
      internalOverride: false,
      observed,
      expected: verified.expected,
    });
    expect(decision).toMatchObject({ allowed: true, reason: "ok", cert: 1 });
  });

  it("negative controls: mismatch, stale, future, bad signature, unbound — signed manifests, not hand-edited expected", () => {
    const signer = mintTestSigner();
    const served = {
      runId: FIXTURE_RUN_ID,
      rows: [{ home: "North River Pike" }],
    };

    setNflCertEnv({
      pub: signer.pub,
      manifest: validManifest(),
      sig: "not-a-real-signature",
    });
    expect(loadVerifiedFootballCertBinding("nfl").reason).toBe(
      "invalid_signature",
    );

    signAndSet(
      signer,
      validManifest({ artifactSha256: sha256CanonicalHex(served) }),
    );
    const verified = loadVerifiedFootballCertBinding("nfl");
    expect(verified.ok).toBe(true);
    const mismatch = evaluateNflSubscriberForecastRelease({
      publicEnabled: true,
      observed: observeForecastArtifact(FIXTURE_RUN_ID, { other: true }),
      expected: verified.expected,
    });
    expect(mismatch.allowed).toBe(false);
    expect(mismatch.reason).toBe("sha256_mismatch");

    signAndSet(
      signer,
      validManifest({
        artifactSha256: sha256CanonicalHex(served),
        certifiedAt: "2020-01-01T00:00:00.000Z",
        maxAgeHours: 1,
      }),
    );
    const staleVerified = loadVerifiedFootballCertBinding("nfl");
    expect(staleVerified.ok).toBe(true);
    const stale = evaluateNflSubscriberForecastRelease({
      publicEnabled: true,
      observed: observeForecastArtifact(FIXTURE_RUN_ID, served),
      expected: staleVerified.expected,
    });
    expect(stale.reason).toBe("stale");

    signAndSet(
      signer,
      validManifest({
        artifactSha256: sha256CanonicalHex(served),
        certifiedAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      }),
    );
    const futureVerified = loadVerifiedFootballCertBinding("nfl");
    expect(futureVerified.ok).toBe(true);
    const future = evaluateNflSubscriberForecastRelease({
      publicEnabled: true,
      observed: observeForecastArtifact(FIXTURE_RUN_ID, served),
      expected: futureVerified.expected,
    });
    expect(future.reason).toBe("future_certified_at");

    const unbound = evaluateNflSubscriberForecastRelease({
      publicEnabled: true,
      observed: observeForecastArtifact(FIXTURE_RUN_ID, served),
      expected: {
        runId: null,
        sha256: null,
        certifiedAt: null,
        maxAgeHours: 168,
      },
    });
    expect(unbound.reason).toBe("unbound_certified_slot");
  });
});
