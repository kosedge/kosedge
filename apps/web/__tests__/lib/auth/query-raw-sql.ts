import { expect } from "vitest";

/** Rebuild tagged-template SQL the way Prisma binds `$1`, `$2`, … */
export function sqlTextFromQueryRawCall(args: unknown[]): string {
  const strings = args[0];
  const values = args.slice(1);
  if (Array.isArray(strings)) {
    return Array.from(strings as string[]).reduce((sql, part, i) => {
      return sql + part + (i < values.length ? `$${i + 1}` : "");
    }, "");
  }
  return String(strings ?? "");
}

export function expectCaseFoldedEmailSql(args: unknown[]): void {
  const sql = sqlTextFromQueryRawCall(args);
  expect(sql).toContain("lower(");
  expect(sql).toContain("=");
  expect(sql).not.toMatch(/\bILIKE\b/i);
  expect(sql).not.toMatch(/\bLIKE\b/i);
}
