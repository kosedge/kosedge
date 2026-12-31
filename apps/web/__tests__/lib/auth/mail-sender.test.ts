import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  EXISTING_ACCOUNT_NOTICE_TEXT,
  getMailSender,
  NO_OP_MAIL_DELIVERED_CAP,
  NoOpMailSender,
  queueExistingAccountNotice,
  resetNoOpMailSenderForTests,
} from "@/lib/auth/mail-sender";

describe("NoOpMailSender", () => {
  it("records messages without throwing and without a paid SDK", async () => {
    const mailer = new NoOpMailSender();
    await mailer.send({
      to: "user@example.com",
      subject: "test",
      text: "body",
    });
    expect(mailer.delivered).toHaveLength(1);
    expect(mailer.delivered[0]?.to).toBe("user@example.com");
  });

  it("caps the delivered list at a ring of 50", async () => {
    const mailer = new NoOpMailSender();
    for (let i = 0; i < NO_OP_MAIL_DELIVERED_CAP + 5; i++) {
      await mailer.send({
        to: `user-${i}@example.com`,
        subject: "test",
        text: "body",
      });
    }
    expect(mailer.delivered).toHaveLength(NO_OP_MAIL_DELIVERED_CAP);
    expect(mailer.delivered[0]?.to).toBe("user-5@example.com");
    expect(mailer.delivered[NO_OP_MAIL_DELIVERED_CAP - 1]?.to).toBe(
      `user-${NO_OP_MAIL_DELIVERED_CAP + 4}@example.com`,
    );
  });

  it("queues an existing-account notice on the no-op adapter", async () => {
    resetNoOpMailSenderForTests();
    await queueExistingAccountNotice("user@example.com");
    const mailer = getMailSender() as NoOpMailSender;
    expect(mailer.delivered).toHaveLength(1);
    expect(mailer.delivered[0]?.to).toBe("user@example.com");
    expect(mailer.delivered[0]?.text).toBe(EXISTING_ACCOUNT_NOTICE_TEXT);
  });

  it("does not import a paid mail provider", () => {
    const src = readFileSync(
      path.join(process.cwd(), "lib/auth/mail-sender.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/resend|sendgrid|postmark|mailgun|ses|nodemailer/i);
    expect(src).toContain("NoOpMailSender");
  });
});
