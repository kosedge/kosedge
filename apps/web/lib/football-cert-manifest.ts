/**
 * T8 — signed football cert manifest.
 *
 * Certification authority belongs to IMV or Ryan. The Ed25519 key holder
 * is Ryan. Only Ryan sets production env (`NFL_CERT_SIGNER_PUBKEY` /
 * `CFB_CERT_SIGNER_PUBKEY`, `*_CERT_MANIFEST`, `*_CERT_MANIFEST_SIG`).
 * Builders and agents cannot mint a pass. Never read NEXT_PUBLIC_*.
 *
 * Observed is always hashed from the payload about to be returned.
 * Nothing in env (including any SERVED_ARTIFACT) may stand in for it.
 *
 * Do not generate or commit a production key. Tests mint ephemeral keys.
 */
import "server-only";

import {
  createHash,
  createPublicKey,
  verify as verifyEd25519,
  type KeyObject,
} from "node:crypto";
import {
  NFL_FAIR_LINES_CERT_MAX_AGE_HOURS,
  registerFootballCertExpectedLoader,
  type NflFairLinesCertifiedBinding,
  type NflFairLinesCertObserved,
} from "@/lib/cfb-edge-board-public";

export const FOOTBALL_CERT_SIGNERS = ["ryan", "imv"] as const;
export type FootballCertSigner = (typeof FOOTBALL_CERT_SIGNERS)[number];

export const FOOTBALL_CERT_SPORTS = ["nfl", "cfb"] as const;
export type FootballCertSport = (typeof FOOTBALL_CERT_SPORTS)[number];

export type FootballCertManifest = {
  runId: string;
  artifactSha256: string;
  certifiedAt: string;
  maxAgeHours: number;
  signer: FootballCertSigner;
  sport: FootballCertSport;
};

export type FootballCertVerifyReason =
  | "ok"
  | "missing_signer_key"
  | "missing_manifest"
  | "missing_signature"
  | "invalid_signature"
  | "invalid_manifest"
  | "invalid_signer"
  | "sport_mismatch"
  | "max_age_hours_exceeded";

export type FootballCertVerifyResult = {
  ok: boolean;
  reason: FootballCertVerifyReason;
  expected: NflFairLinesCertifiedBinding;
  manifest: FootballCertManifest | null;
};

const SHA256_HEX = /^[a-f0-9]{64}$/;
const UNBOUND: NflFairLinesCertifiedBinding = {
  runId: null,
  sha256: null,
  certifiedAt: null,
  maxAgeHours: 168,
};

function envName(sport: "nfl" | "cfb", suffix: string): string {
  return sport === "nfl" ? `NFL_CERT_${suffix}` : `CFB_CERT_${suffix}`;
}

function readServerEnv(name: string): string | null {
  if (name.startsWith("NEXT_PUBLIC_")) return null;
  const v = process.env[name];
  if (typeof v !== "string") return null;
  const n = v.trim();
  return n ? n : null;
}

export function canonicalFootballCertManifestJson(
  manifest: FootballCertManifest,
): string {
  return JSON.stringify({
    artifactSha256: manifest.artifactSha256,
    certifiedAt: manifest.certifiedAt,
    maxAgeHours: manifest.maxAgeHours,
    runId: manifest.runId,
    signer: manifest.signer,
    sport: manifest.sport,
  });
}

export function sha256CanonicalHex(value: unknown): string {
  return createHash("sha256")
    .update(canonicalJson(value), "utf8")
    .digest("hex");
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(rec[key])}`)
    .join(",")}}`;
}

function parseManifest(raw: string): FootballCertManifest | null {
  try {
    const parsed = JSON.parse(raw) as Partial<FootballCertManifest>;
    if (
      typeof parsed.runId !== "string" ||
      !parsed.runId.trim() ||
      typeof parsed.artifactSha256 !== "string" ||
      !SHA256_HEX.test(parsed.artifactSha256.toLowerCase()) ||
      typeof parsed.certifiedAt !== "string" ||
      !parsed.certifiedAt.trim() ||
      typeof parsed.maxAgeHours !== "number" ||
      !Number.isFinite(parsed.maxAgeHours) ||
      typeof parsed.signer !== "string" ||
      typeof parsed.sport !== "string"
    ) {
      return null;
    }
    const signer = parsed.signer.trim().toLowerCase();
    if (signer !== "ryan" && signer !== "imv") return null;
    const sport = parsed.sport.trim().toLowerCase();
    if (sport !== "nfl" && sport !== "cfb") return null;
    if (
      parsed.maxAgeHours <= 0 ||
      parsed.maxAgeHours > NFL_FAIR_LINES_CERT_MAX_AGE_HOURS
    ) {
      return null;
    }
    return {
      runId: parsed.runId.trim(),
      artifactSha256: parsed.artifactSha256.trim().toLowerCase(),
      certifiedAt: parsed.certifiedAt.trim(),
      maxAgeHours: parsed.maxAgeHours,
      signer,
      sport,
    };
  } catch {
    return null;
  }
}

function publicKeyFromEnv(raw: string): KeyObject | null {
  try {
    if (raw.includes("BEGIN PUBLIC KEY")) {
      return createPublicKey(raw);
    }
    return createPublicKey({
      key: Buffer.from(raw, "base64"),
      format: "der",
      type: "spki",
    });
  } catch {
    return null;
  }
}

function fail(reason: FootballCertVerifyReason): FootballCertVerifyResult {
  return { ok: false, reason, expected: UNBOUND, manifest: null };
}

export function loadVerifiedFootballCertBinding(
  sport: "nfl" | "cfb",
): FootballCertVerifyResult {
  const pubRaw = readServerEnv(envName(sport, "SIGNER_PUBKEY"));
  if (!pubRaw) return fail("missing_signer_key");
  const key = publicKeyFromEnv(pubRaw);
  if (!key) return fail("missing_signer_key");

  const manifestRaw = readServerEnv(envName(sport, "MANIFEST"));
  if (!manifestRaw) return fail("missing_manifest");
  const manifest = parseManifest(manifestRaw);
  if (!manifest) {
    try {
      const parsed = JSON.parse(manifestRaw) as { maxAgeHours?: unknown };
      if (
        typeof parsed.maxAgeHours === "number" &&
        parsed.maxAgeHours > NFL_FAIR_LINES_CERT_MAX_AGE_HOURS
      ) {
        return fail("max_age_hours_exceeded");
      }
    } catch {
      /* invalid JSON falls through */
    }
    return fail("invalid_manifest");
  }
  if (manifest.sport !== sport) return fail("sport_mismatch");
  if (manifest.signer !== "ryan" && manifest.signer !== "imv") {
    return fail("invalid_signer");
  }

  const sigRaw = readServerEnv(envName(sport, "MANIFEST_SIG"));
  if (!sigRaw) return fail("missing_signature");
  let signature: Buffer;
  try {
    signature = Buffer.from(sigRaw, "base64");
  } catch {
    return fail("invalid_signature");
  }
  if (signature.length === 0) return fail("missing_signature");

  const canonical = canonicalFootballCertManifestJson(manifest);
  let ok = false;
  try {
    ok = verifyEd25519(null, Buffer.from(canonical, "utf8"), key, signature);
  } catch {
    return fail("invalid_signature");
  }
  if (!ok) return fail("invalid_signature");

  return {
    ok: true,
    reason: "ok",
    manifest,
    expected: {
      runId: manifest.runId,
      sha256: manifest.artifactSha256,
      certifiedAt: manifest.certifiedAt,
      maxAgeHours: manifest.maxAgeHours,
    },
  };
}

function runIdFromRecord(rec: Record<string, unknown>): string | null {
  for (const key of [
    "runId",
    "run_id",
    "modelRunId",
    "model_run_id",
    "modelRunIdA",
    "modelVersion",
    "model_version",
    "engine_version",
  ]) {
    const value = rec[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function extractForecastRunId(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const rec = body as Record<string, unknown>;
  const top = runIdFromRecord(rec);
  if (top) return top;
  for (const nested of [rec.curve, rec.result, rec.model]) {
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      const found = runIdFromRecord(nested as Record<string, unknown>);
      if (found) return found;
      const nestedRec = nested as Record<string, unknown>;
      for (const list of [nestedRec.points, nestedRec.combos]) {
        if (Array.isArray(list) && list[0] && typeof list[0] === "object") {
          const fromItem = runIdFromRecord(list[0] as Record<string, unknown>);
          if (fromItem) return fromItem;
        }
      }
    }
  }
  return null;
}

export function observeForecastArtifact(
  runId: string | null | undefined,
  artifact: unknown,
): NflFairLinesCertObserved {
  const id = typeof runId === "string" && runId.trim() ? runId.trim() : null;
  if (artifact == null) {
    return { runId: id, sha256: null, at: new Date() };
  }
  return {
    runId: id,
    sha256: sha256CanonicalHex(artifact),
    at: new Date(),
  };
}

export function expectedBindingFromVerifiedCert(
  sport: "nfl" | "cfb",
): NflFairLinesCertifiedBinding {
  return loadVerifiedFootballCertBinding(sport).expected;
}

registerFootballCertExpectedLoader(expectedBindingFromVerifiedCert);
