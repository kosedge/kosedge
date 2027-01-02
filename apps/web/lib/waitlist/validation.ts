import { z } from "zod";
import type { WaitlistJoinInput } from "./types";

const EMAIL_MAX = 254;
const NAME_MAX = 100;
const SOURCE_MAX = 64;
const TOKEN_MIN = 16;
const TOKEN_MAX = 128;
const COMPANY_MAX = 200;

export type WaitlistIssue = { message: string; path: Array<string | number> };

const emailSchema = z
  .string()
  .trim()
  .min(3, "Enter a valid email address.")
  .max(EMAIL_MAX, "Enter a valid email address.")
  .email("Enter a valid email address.")
  .transform((value) => value.toLowerCase());

const nameSchema = z
  .string()
  .trim()
  .max(NAME_MAX, "Name is too long.")
  .optional();

const sourceSchema = z
  .string()
  .trim()
  .max(SOURCE_MAX, "Source is too long.")
  .optional();

export const waitlistJoinSchema = z
  .object({
    email: emailSchema,
    name: nameSchema,
    foundingMemberInterest: z.boolean().optional().default(false),
    consent: z.boolean().refine((value) => value === true, {
      message: "Consent is required to join the waitlist.",
    }),
    company: z.string().max(COMPANY_MAX).optional(),
    source: sourceSchema,
  })
  .strict();

export const waitlistConfirmSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(TOKEN_MIN, "Invalid confirmation token.")
      .max(TOKEN_MAX, "Invalid confirmation token.")
      .regex(/^[a-fA-F0-9]+$/, "Invalid confirmation token."),
  })
  .strict();

export type ParsedWaitlistJoin = z.infer<typeof waitlistJoinSchema>;
export type ParsedWaitlistConfirm = z.infer<typeof waitlistConfirmSchema>;

function toIssues(
  issues: ReadonlyArray<{ message: string; path: PropertyKey[] }>,
): WaitlistIssue[] {
  return issues.map((issue) => ({
    message: issue.message,
    path: issue.path.map((part) =>
      typeof part === "symbol" ? String(part) : part,
    ),
  }));
}

export function parseWaitlistJoin(
  body: unknown,
):
  | { ok: true; data: ParsedWaitlistJoin }
  | { ok: false; issues: WaitlistIssue[] } {
  const parsed = waitlistJoinSchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, issues: toIssues(parsed.error.issues) };
  }
  return { ok: true, data: parsed.data };
}

export function parseWaitlistConfirm(
  body: unknown,
):
  | { ok: true; data: ParsedWaitlistConfirm }
  | { ok: false; issues: WaitlistIssue[] } {
  const parsed = waitlistConfirmSchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, issues: toIssues(parsed.error.issues) };
  }
  return { ok: true, data: parsed.data };
}

export function isHoneypotFilled(
  input: WaitlistJoinInput | ParsedWaitlistJoin,
): boolean {
  const company = input.company;
  return typeof company === "string" && company.trim().length > 0;
}
