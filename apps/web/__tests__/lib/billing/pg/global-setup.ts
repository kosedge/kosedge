import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  applyBillingSchema,
  assertDisposablePostgresUrl,
  createDisposableDatabase,
  describeUrl,
} from "./apply-schema";

const STATE_FILE = path.join(os.tmpdir(), "kosedge-billing-pg-state.json");

export default async function globalSetup() {
  const required = process.env.BILLING_PG_INTEGRATION === "1";
  const sourceUrl = process.env.DATABASE_URL ?? "";
  if (!required) {
    fs.writeFileSync(
      STATE_FILE,
      JSON.stringify({ skipped: true, reason: "BILLING_PG_INTEGRATION!=1" }),
    );
    return () => undefined;
  }
  assertDisposablePostgresUrl(sourceUrl);
  const { url, dbName } = await createDisposableDatabase(sourceUrl);
  process.env.DATABASE_URL = url;
  const applied = await applyBillingSchema(url);
  fs.writeFileSync(
    STATE_FILE,
    JSON.stringify({
      skipped: false,
      sourceUrl,
      url,
      dbName,
      files: applied.files,
      describe: describeUrl(url),
    }),
  );
  return async () => {
    const { dropDisposableDatabase } = await import("./apply-schema");
    await dropDisposableDatabase(sourceUrl, dbName);
    try {
      fs.unlinkSync(STATE_FILE);
    } catch {
      /* ignore */
    }
  };
}
