import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const webRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../",
);
const prismaDir = path.join(webRoot, "prisma");
const fileOnlyDir = path.join(prismaDir, "file_only_migrations");
const migrationsDir = path.join(prismaDir, "migrations");

const LEGACY_EXPIRED_ID = "legacy_expired_059";
const LEGACY_ACTIVE_ID = "legacy_active_059";

export const BILLING_TABLES = [
  "User",
  "StripeWebhookEvent",
  "StripeInvoiceMap",
  "StripePaymentIntentMap",
  "StripeChargeMap",
  "StripePendingDispute",
  "StripeClosedDispute",
  "StripePendingCheckout",
] as const;

/** Prisma DateTime without @db.Timestamptz → timestamp(3). */
const PRISMA_BILLING_COLUMNS: Record<string, Record<string, string>> = {
  User: {
    id: "text",
    email: "text",
    emailVerified: "timestamp",
    name: "text",
    password: "text",
    image: "text",
    role: "UserRole",
    subscriptionStatus: "SubscriptionStatus",
    subscriptionPlan: "text",
    subscriptionStart: "timestamp",
    subscriptionEnd: "timestamp",
    stripeCustomerId: "text",
    stripeSubscriptionId: "text",
    stripePriceId: "text",
    cancelAtPeriodEnd: "bool",
    graceUntil: "timestamp",
    billingDisputeOpen: "bool",
    lastStripeEventCreated: "int4",
    lastStripeEventId: "text",
    billingDisputeId: "text",
    billingDisputeEventCreated: "int4",
    refundRevokedAt: "timestamp",
    createdAt: "timestamp",
    updatedAt: "timestamp",
  },
  StripeWebhookEvent: {
    id: "text",
    type: "text",
    livemode: "bool",
    status: "StripeWebhookEventStatus",
    processedAt: "timestamp",
    claimToken: "text",
    claimedAt: "timestamp",
  },
  StripeInvoiceMap: {
    invoiceId: "text",
    customerId: "text",
    subscriptionId: "text",
    userId: "text",
    createdAt: "timestamp",
    updatedAt: "timestamp",
  },
  StripePaymentIntentMap: {
    paymentIntentId: "text",
    invoiceId: "text",
    createdAt: "timestamp",
    updatedAt: "timestamp",
  },
  StripeChargeMap: {
    chargeId: "text",
    paymentIntentId: "text",
    createdAt: "timestamp",
    updatedAt: "timestamp",
  },
  StripePendingDispute: {
    disputeId: "text",
    chargeId: "text",
    paymentIntentId: "text",
    eventCreated: "int4",
    status: "text",
    closed: "bool",
    createdAt: "timestamp",
  },
  StripeClosedDispute: {
    disputeId: "text",
    status: "text",
    eventCreated: "int4",
    createdAt: "timestamp",
  },
  StripePendingCheckout: {
    id: "text",
    userId: "text",
    plan: "text",
    sessionId: "text",
    stripeExpiresAt: "timestamp",
    idempotencyKey: "text",
    expiresAt: "timestamp",
    createdAt: "timestamp",
  },
};

const NFL_057_COLUMNS = [
  "model_fair_spread_home",
  "model_fair_total",
  "model_fair_home_ml",
  "model_fair_away_ml",
  "model_fair_home_win_prob",
  "model_fair_away_win_prob",
  "kei_fair_spread_home",
  "kei_fair_total",
  "kei_fair_home_ml",
  "kei_fair_away_ml",
  "kei_fair_home_win_prob",
  "kei_fair_away_win_prob",
] as const;

export function splitSqlStatements(sql: string): string[] {
  const out: string[] = [];
  let buf = "";
  let i = 0;
  let inSingle = false;
  let dollar: string | null = null;
  while (i < sql.length) {
    const c = sql[i];
    if (dollar) {
      if (sql.startsWith(dollar, i)) {
        buf += dollar;
        i += dollar.length;
        dollar = null;
        continue;
      }
      buf += c;
      i += 1;
      continue;
    }
    if (inSingle) {
      if (c === "'" && sql[i + 1] === "'") {
        buf += "''";
        i += 2;
        continue;
      }
      if (c === "'") inSingle = false;
      buf += c;
      i += 1;
      continue;
    }
    if (c === "-" && sql[i + 1] === "-") {
      const nl = sql.indexOf("\n", i);
      i = nl === -1 ? sql.length : nl;
      buf += "\n";
      continue;
    }
    if (c === "'") {
      inSingle = true;
      buf += c;
      i += 1;
      continue;
    }
    if (c === "$") {
      const m = sql.slice(i).match(/^\$[A-Za-z0-9_]*\$/);
      if (m) {
        dollar = m[0];
        buf += m[0];
        i += m[0].length;
        continue;
      }
    }
    if (c === ";") {
      const stmt = buf.trim();
      if (stmt) out.push(stmt);
      buf = "";
      i += 1;
      continue;
    }
    buf += c;
    i += 1;
  }
  const last = buf.trim();
  if (last) out.push(last);
  return out;
}

function redactDatabaseUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.password) parsed.password = "***";
    return `${parsed.protocol}//${parsed.username ? `${parsed.username}:***@` : ""}${parsed.host}${parsed.pathname}`;
  } catch {
    return "(unparseable DATABASE_URL)";
  }
}

export function assertDisposablePostgresUrl(url: string): void {
  if (!url || url.trim().length === 0) {
    throw new Error(
      "DATABASE_URL is required for billing Postgres integration",
    );
  }
  if (process.env.STRIPE_LIVE_ENABLED === "true") {
    throw new Error(
      "Refusing billing Postgres integration while STRIPE_LIVE_ENABLED=true",
    );
  }
  const lower = url.toLowerCase();
  if (
    /railway|rlwy\.net|neon\.tech|supabase\.co|amazonaws\.com|render\.com|cosmos|prod|production/.test(
      lower,
    )
  ) {
    throw new Error(
      "Refusing billing Postgres integration: DATABASE_URL is not a disposable local/CI host",
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("DATABASE_URL is not a valid URL");
  }
  const host = parsed.hostname;
  const okHost =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "postgres";
  if (!okHost) {
    throw new Error(
      `Refusing billing Postgres integration: host ${host} is not local/CI`,
    );
  }
}

async function execSqlFile(client: pg.Client, filePath: string): Promise<void> {
  const sql = fs.readFileSync(filePath, "utf8");
  for (const stmt of splitSqlStatements(sql)) {
    await client.query(stmt);
  }
}

export type ApplyResult = {
  url: string;
  dbName: string;
  files: string[];
  legacyExpiredRefundRevokedAt: Date | null;
  legacyActiveRefundRevokedAt: Date | null;
};

export async function createDisposableDatabase(
  sourceUrl: string,
): Promise<{ url: string; dbName: string }> {
  assertDisposablePostgresUrl(sourceUrl);
  const dbName = `billing_pg_${randomBytes(6).toString("hex")}`;
  const admin = new pg.Client({
    connectionString: sourceUrl,
    connectionTimeoutMillis: 5000,
  });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await admin.end();
  }
  const parsed = new URL(sourceUrl);
  parsed.pathname = `/${dbName}`;
  return { url: parsed.toString(), dbName };
}

export async function dropDisposableDatabase(
  sourceUrl: string,
  dbName: string,
): Promise<void> {
  if (!/^billing_pg_[0-9a-f]+$/.test(dbName)) {
    throw new Error("Refusing to drop a database that is not billing_pg_*");
  }
  const admin = new pg.Client({
    connectionString: sourceUrl,
    connectionTimeoutMillis: 5000,
  });
  await admin.connect();
  try {
    await admin.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [dbName],
    );
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
  } finally {
    await admin.end();
  }
}

export async function applyBillingSchema(url: string): Promise<ApplyResult> {
  assertDisposablePostgresUrl(url);
  const files: string[] = [
    path.join(migrationsDir, "20260129194513_init", "migration.sql"),
    path.join(fileOnlyDir, "integration_base_web_user.sql"),
    path.join(migrationsDir, "20261231120000_stripe_billing", "migration.sql"),
    path.join(
      migrationsDir,
      "20261231180000_account_lifecycle",
      "migration.sql",
    ),
    path.join(migrationsDir, "20261231190000_retention_p4", "migration.sql"),
    path.join(fileOnlyDir, "integration_base_nfl_market_projections_stub.sql"),
    path.join(fileOnlyDir, "057_nfl_model_kei_fair_columns.sql"),
    path.join(fileOnlyDir, "058_billing_webhook_watermark.sql"),
  ];
  const client = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: 5000,
  });
  await client.connect();
  try {
    for (const file of files) {
      await execSqlFile(client, file);
    }

    await client.query(
      `INSERT INTO "User" (
         "id", "email", "name", "password", "role",
         "subscriptionStatus", "updatedAt"
       ) VALUES
         ($1, $2, 'legacy expired', NULL, 'USER', 'EXPIRED', NOW()),
         ($3, $4, 'legacy active', NULL, 'USER', 'ACTIVE', NOW())`,
      [
        LEGACY_EXPIRED_ID,
        "legacy-expired@example.test",
        LEGACY_ACTIVE_ID,
        "legacy-active@example.test",
      ],
    );

    await execSqlFile(
      client,
      path.join(fileOnlyDir, "059_billing_payment_mapping.sql"),
    );
    await execSqlFile(
      client,
      path.join(fileOnlyDir, "060_billing_closed_dispute.sql"),
    );

    const expired = await client.query<{ refundRevokedAt: Date | null }>(
      `SELECT "refundRevokedAt" FROM "User" WHERE "id" = $1`,
      [LEGACY_EXPIRED_ID],
    );
    const active = await client.query<{ refundRevokedAt: Date | null }>(
      `SELECT "refundRevokedAt" FROM "User" WHERE "id" = $1`,
      [LEGACY_ACTIVE_ID],
    );

    return {
      url,
      dbName: new URL(url).pathname.replace(/^\//, ""),
      files: [
        ...files.map((f) => path.relative(webRoot, f)),
        "059_billing_payment_mapping.sql",
        "060_billing_closed_dispute.sql",
      ],
      legacyExpiredRefundRevokedAt: expired.rows[0]?.refundRevokedAt ?? null,
      legacyActiveRefundRevokedAt: active.rows[0]?.refundRevokedAt ?? null,
    };
  } finally {
    await client.end();
  }
}

export type ColumnMismatch = {
  table: string;
  column: string;
  expected: string;
  actual: string | null;
};

export async function diffBillingSchemaVsPrisma(
  url: string,
): Promise<ColumnMismatch[]> {
  const client = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: 5000,
  });
  await client.connect();
  try {
    const mismatches: ColumnMismatch[] = [];
    for (const [table, cols] of Object.entries(PRISMA_BILLING_COLUMNS)) {
      const res = await client.query<{
        column_name: string;
        udt_name: string;
      }>(
        `SELECT column_name, udt_name
           FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1`,
        [table],
      );
      const actual = new Map(res.rows.map((r) => [r.column_name, r.udt_name]));
      for (const [column, expected] of Object.entries(cols)) {
        const got = actual.get(column) ?? null;
        if (got !== expected) {
          mismatches.push({ table, column, expected, actual: got });
        }
      }
      for (const [column, udt] of actual) {
        if (!(column in cols)) {
          mismatches.push({
            table,
            column,
            expected: "(absent in Prisma)",
            actual: udt,
          });
        }
      }
    }
    return mismatches;
  } finally {
    await client.end();
  }
}

export async function assertNfl057Columns(url: string): Promise<string[]> {
  const client = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: 5000,
  });
  await client.connect();
  try {
    const res = await client.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'nfl_market_projections'`,
    );
    const have = new Set(res.rows.map((r) => r.column_name));
    return NFL_057_COLUMNS.filter((c) => !have.has(c));
  } finally {
    await client.end();
  }
}

export async function assertNfl057Ledger(url: string): Promise<boolean> {
  const client = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: 5000,
  });
  await client.connect();
  try {
    const res = await client.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
          WHERE table_schema = 'public'
            AND table_name = 'nfl_fair_adjustment_ledger'
       ) AS exists`,
    );
    return res.rows[0]?.exists === true;
  } finally {
    await client.end();
  }
}

export function describeUrl(url: string): string {
  return redactDatabaseUrl(url);
}

export { LEGACY_EXPIRED_ID, LEGACY_ACTIVE_ID };
