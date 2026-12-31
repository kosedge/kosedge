import {
  defaultReadSourceBytes,
  isAllowedInsightSourcePath,
  isFixtureClearancePath,
  isInsightContentHash,
  normalizeInsightSourcePath,
} from "./hash";
import {
  RILEY_NASH_EDITOR,
  type InsightClearanceAttestation,
  type InsightPublishContext,
} from "./types";

export function shouldHonorFixtureClearances(
  ctx?: InsightPublishContext,
): boolean {
  if (ctx?.honorFixtureClearances != null) return ctx.honorFixtureClearances;
  if (process.env.INSIGHTS_ALLOW_FIXTURE_CLEARANCES === "1") return true;
  return process.env.NODE_ENV === "test";
}

export function isFixtureAttestation(
  attestation: InsightClearanceAttestation,
  paths: { attestationPath: string; sourceMdPath: string },
): boolean {
  if (attestation.fixture === true) return true;
  if (isFixtureClearancePath(paths.attestationPath)) return true;
  if (isFixtureClearancePath(paths.sourceMdPath)) return true;
  return false;
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseClearanceAttestation(
  raw: unknown,
): InsightClearanceAttestation | null {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const slug = asNonEmptyString(obj.slug);
  const verdict = asNonEmptyString(obj.verdict);
  const editor = asNonEmptyString(obj.editor);
  const sourceMdSha256 = asNonEmptyString(obj.sourceMdSha256);
  const catalogSha256 = asNonEmptyString(obj.catalogSha256);
  const gateNoteSha256 = asNonEmptyString(obj.gateNoteSha256);
  const gateNotePath = asNonEmptyString(obj.gateNotePath);
  const clearedAt = asNonEmptyString(obj.clearedAt);
  if (
    !slug ||
    !verdict ||
    !editor ||
    !sourceMdSha256 ||
    !catalogSha256 ||
    !gateNoteSha256 ||
    !gateNotePath ||
    !clearedAt
  ) {
    return null;
  }
  if (
    !isInsightContentHash(sourceMdSha256) ||
    !isInsightContentHash(catalogSha256) ||
    !isInsightContentHash(gateNoteSha256)
  ) {
    return null;
  }
  const attestation: InsightClearanceAttestation = {
    slug,
    verdict,
    editor,
    sourceMdSha256,
    catalogSha256,
    gateNoteSha256,
    gateNotePath,
    clearedAt,
  };
  if (obj.fixture === true) attestation.fixture = true;
  return attestation;
}

export function loadClearanceAttestation(
  attestationPath: string,
  ctx?: InsightPublishContext,
): InsightClearanceAttestation | null {
  if (!isAllowedInsightSourcePath(attestationPath)) return null;
  const n = normalizeInsightSourcePath(attestationPath);
  if (!n.endsWith(".json")) return null;
  const reader = ctx?.readSourceBytes ?? defaultReadSourceBytes;
  const bytes = reader(n);
  if (!bytes) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(bytes.toString("utf8"));
  } catch {
    return null;
  }
  return parseClearanceAttestation(parsed);
}

export function isRileyClearVerdict(
  attestation: InsightClearanceAttestation,
): boolean {
  return (
    attestation.verdict === "CLEAR" && attestation.editor === RILEY_NASH_EDITOR
  );
}
