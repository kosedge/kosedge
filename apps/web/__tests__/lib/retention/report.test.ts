import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { generateWeeklyReport } from "@/lib/retention/report";
import { defaultPrefsFor } from "@/lib/retention/prefs";
import { SYNTHETIC_NOW_ISO } from "@/lib/retention/synthetic-fixtures";
import type {
  RetentionAlertRule,
  RetentionWatchlistItem,
} from "@/lib/retention/types";

const REPORT_SRC = readFileSync(
  path.join(process.cwd(), "lib/retention/report.ts"),
  "utf8",
);

describe("generateWeeklyReport", () => {
  it("renders HTML from the watchlist and synthetic fixtures", () => {
    const watchlist: RetentionWatchlistItem[] = [
      {
        id: "wl1",
        userId: "u1",
        kind: "TEAM",
        sportKey: "cfb",
        targetId: "team_osu",
        label: "Ohio State Buckeyes",
        createdAt: SYNTHETIC_NOW_ISO,
        updatedAt: SYNTHETIC_NOW_ISO,
      },
    ];
    const rules: RetentionAlertRule[] = [
      {
        id: "ar1",
        userId: "u1",
        kind: "LINE_MOVE",
        enabled: true,
        sportKey: "cfb",
        targetId: null,
        threshold: 1.5,
        leadMinutes: null,
        createdAt: SYNTHETIC_NOW_ISO,
        updatedAt: SYNTHETIC_NOW_ISO,
      },
    ];

    const report = generateWeeklyReport({
      userId: "u1",
      watchlist,
      rules,
      prefs: defaultPrefsFor("u1", new Date(SYNTHETIC_NOW_ISO)),
      now: SYNTHETIC_NOW_ISO,
    });

    expect(report.source).toBe("synthetic");
    expect(report.sent).toBe(false);
    expect(report.delivery).toBe("never");
    expect(report.watchlistCount).toBe(1);
    expect(report.html).toContain("Ohio State Buckeyes");
    expect(report.html).toContain("In-app only");
    expect(report.html).toContain("never emailed");
    expect(report.html).toContain("DEV/synthetic");
    expect(report.html).not.toContain("What would have fired");
    expect(report.html).not.toContain("Insights on your teams");
    expect(report.html).not.toContain("spread moved");
    expect(report.html).not.toContain("Ohio State spread steam");
    expect(report.html).not.toContain("Week-old Oregon tempo note");
    expect(report.previewHitCount).toBe(0);
  });

  it("escapes untrusted labels in the HTML", () => {
    const report = generateWeeklyReport({
      userId: "u1",
      watchlist: [
        {
          id: "wl1",
          userId: "u1",
          kind: "TEAM",
          sportKey: "cfb",
          targetId: "team_osu",
          label: `<script>alert("xss")</script>`,
          createdAt: SYNTHETIC_NOW_ISO,
          updatedAt: SYNTHETIC_NOW_ISO,
        },
      ],
      rules: [],
      prefs: defaultPrefsFor("u1"),
      now: SYNTHETIC_NOW_ISO,
    });
    expect(report.html).not.toContain(`<script>alert("xss")</script>`);
    expect(report.html).toContain("&lt;script&gt;");
  });

  it("does not import or call a delivery channel", () => {
    expect(REPORT_SRC).not.toMatch(/createWiredDeliveryChannel|delivery\.send/);
    expect(REPORT_SRC).not.toMatch(/nodemailer|twilio|resend|sendgrid/i);
  });
});
