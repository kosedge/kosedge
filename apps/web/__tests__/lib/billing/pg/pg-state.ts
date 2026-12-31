import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const STATE_FILE = path.join(os.tmpdir(), "kosedge-billing-pg-state.json");

export type BillingPgState =
  | { skipped: true; reason: string }
  | {
      skipped: false;
      sourceUrl: string;
      url: string;
      dbName: string;
      files: string[];
      describe: string;
    };

export function readBillingPgState(): BillingPgState {
  if (!fs.existsSync(STATE_FILE)) {
    return { skipped: true, reason: "global-setup did not write state" };
  }
  return JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) as BillingPgState;
}
