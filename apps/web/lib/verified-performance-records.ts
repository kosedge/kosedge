/**
 * Verified, independently approved historical performance records.
 *
 * Public pages may render ONLY rows that pass this schema and the approval
 * gate. The shipped config is empty until an independentValidationId exists.
 * Do not inline win rate, ROI, CLV, or backtest figures.
 *
 * independentValidationId: stamped only by the Model Validation Lead (the
 * independent validator) after a ruling. Publication of that row on public
 * pages also requires owner sign-off. Riley / CoS / writers must not mint
 * this id.
 */

import { z } from "zod";
import shippedConfig from "@/lib/verified-performance-records.json";

export const VERIFIED_PERFORMANCE_METRICS = [
  "ats",
  "mae",
  "brier",
  "clv",
  "roi",
  "win_rate",
  "other",
] as const;

export type VerifiedPerformanceMetric =
  (typeof VERIFIED_PERFORMANCE_METRICS)[number];

export const VerifiedPerformanceRecordSchema = z.object({
  id: z
    .string()
    .min(1)
    .regex(/^[a-z0-9][a-z0-9-_]*$/i, "id must be a slug"),
  sport: z.string().min(1),
  season: z.number().int(),
  market: z.string().min(1),
  metric: z.enum(VERIFIED_PERFORMANCE_METRICS),
  label: z.string().min(1),
  /** Preformatted display value — never computed in the renderer. */
  value: z.string().min(1),
  n: z.number().int().positive().optional(),
  approved: z.literal(true),
  approvedBy: z.string().min(1),
  approvedAt: z
    .string()
    .regex(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/,
      "approvedAt must be ISO-8601 with timezone",
    ),
  /**
   * Stamped only by the Model Validation Lead after a ruling.
   * Publishing the row still needs owner sign-off. Do not mint this id.
   */
  independentValidationId: z.string().min(1),
  sourceFiles: z.array(z.string().min(1)).min(1),
  notes: z.string().optional(),
});

export type VerifiedPerformanceRecord = z.infer<
  typeof VerifiedPerformanceRecordSchema
>;

export const VerifiedPerformanceConfigSchema = z.object({
  schemaVersion: z.literal(1),
  records: z.array(VerifiedPerformanceRecordSchema),
});

export type VerifiedPerformanceConfig = z.infer<
  typeof VerifiedPerformanceConfigSchema
>;

export function isApprovedPerformanceRecord(
  row: unknown,
): row is VerifiedPerformanceRecord {
  return VerifiedPerformanceRecordSchema.safeParse(row).success;
}

export function selectApprovedRecords(
  rows: readonly unknown[] | null | undefined,
): VerifiedPerformanceRecord[] {
  if (!rows?.length) return [];
  const approved: VerifiedPerformanceRecord[] = [];
  for (const row of rows) {
    const parsed = VerifiedPerformanceRecordSchema.safeParse(row);
    if (parsed.success) approved.push(parsed.data);
  }
  return approved;
}

export function parseVerifiedPerformanceConfig(
  raw: unknown,
): VerifiedPerformanceConfig {
  return VerifiedPerformanceConfigSchema.parse(raw);
}

export function loadShippedVerifiedPerformanceConfig(): VerifiedPerformanceConfig {
  return parseVerifiedPerformanceConfig(shippedConfig);
}

export function loadShippedApprovedPerformanceRecords(): VerifiedPerformanceRecord[] {
  return loadShippedVerifiedPerformanceConfig().records;
}
