import { RetentionValidationError } from "./errors";
import { isSportKey } from "./prefs";
import type {
  CreateAlertRuleInput,
  CreateWatchlistInput,
  RetentionAlertKind,
  RetentionWatchlistKind,
  UpdateAlertRuleInput,
} from "./types";
import { RETENTION_ALERT_KINDS, RETENTION_WATCHLIST_KINDS } from "./types";

const LABEL_MAX = 80;
const TARGET_MAX = 64;

function asRecord(body: unknown): Record<string, unknown> {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw new RetentionValidationError("JSON object required");
  }
  return body as Record<string, unknown>;
}

function readString(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new RetentionValidationError(`${field} is required`);
  }
  return value.trim();
}

function optionalString(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") {
    throw new RetentionValidationError("expected a string or null");
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function optionalBool(value: unknown): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") {
    throw new RetentionValidationError("expected a boolean");
  }
  return value;
}

function optionalNumber(
  value: unknown,
  field: string,
): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new RetentionValidationError(`${field} must be a number`);
  }
  return value;
}

export function parseWatchlistCreate(body: unknown): CreateWatchlistInput {
  const rec = asRecord(body);
  const kind = readString(rec.kind, "kind") as RetentionWatchlistKind;
  if (!(RETENTION_WATCHLIST_KINDS as readonly string[]).includes(kind)) {
    throw new RetentionValidationError("kind must be TEAM or GAME");
  }
  const sportKey = readString(rec.sportKey, "sportKey");
  if (!isSportKey(sportKey)) {
    throw new RetentionValidationError("sportKey is not a known sport");
  }
  const targetId = readString(rec.targetId, "targetId");
  if (targetId.length > TARGET_MAX) {
    throw new RetentionValidationError("targetId is too long");
  }
  const label = readString(rec.label, "label");
  if (label.length > LABEL_MAX) {
    throw new RetentionValidationError("label is too long");
  }
  return { kind, sportKey, targetId, label };
}

export function parseAlertRuleCreate(body: unknown): CreateAlertRuleInput {
  const rec = asRecord(body);
  const kind = readString(rec.kind, "kind") as RetentionAlertKind;
  if (!(RETENTION_ALERT_KINDS as readonly string[]).includes(kind)) {
    throw new RetentionValidationError(
      "kind must be LINE_MOVE, GAME_START, or NEW_INSIGHT",
    );
  }

  const sportRaw = optionalString(rec.sportKey);
  if (sportRaw && !isSportKey(sportRaw)) {
    throw new RetentionValidationError("sportKey is not a known sport");
  }

  const threshold = optionalNumber(rec.threshold, "threshold");
  if (threshold != null && (threshold < 0.5 || threshold > 20)) {
    throw new RetentionValidationError("threshold must be between 0.5 and 20");
  }
  const leadMinutes = optionalNumber(rec.leadMinutes, "leadMinutes");
  if (
    leadMinutes != null &&
    (!Number.isInteger(leadMinutes) || leadMinutes < 5 || leadMinutes > 1440)
  ) {
    throw new RetentionValidationError("leadMinutes must be 5–1440");
  }

  return {
    kind,
    enabled: optionalBool(rec.enabled),
    sportKey:
      sportRaw === undefined
        ? undefined
        : (sportRaw as CreateAlertRuleInput["sportKey"]),
    targetId: optionalString(rec.targetId),
    threshold,
    leadMinutes,
  };
}

export function parseAlertRuleUpdate(body: unknown): UpdateAlertRuleInput {
  const rec = asRecord(body);
  const sportRaw = optionalString(rec.sportKey);
  if (sportRaw && !isSportKey(sportRaw)) {
    throw new RetentionValidationError("sportKey is not a known sport");
  }
  const threshold = optionalNumber(rec.threshold, "threshold");
  if (threshold != null && (threshold < 0.5 || threshold > 20)) {
    throw new RetentionValidationError("threshold must be between 0.5 and 20");
  }
  const leadMinutes = optionalNumber(rec.leadMinutes, "leadMinutes");
  if (
    leadMinutes != null &&
    (!Number.isInteger(leadMinutes) || leadMinutes < 5 || leadMinutes > 1440)
  ) {
    throw new RetentionValidationError("leadMinutes must be 5–1440");
  }
  return {
    enabled: optionalBool(rec.enabled),
    sportKey:
      sportRaw === undefined
        ? undefined
        : (sportRaw as UpdateAlertRuleInput["sportKey"]),
    targetId: optionalString(rec.targetId),
    threshold,
    leadMinutes,
  };
}
