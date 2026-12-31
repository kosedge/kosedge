import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NoOpMailSender } from "@/lib/auth/mail-sender";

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

  it("does not import a paid mail provider", () => {
    const src = readFileSync(
      path.join(process.cwd(), "lib/auth/mail-sender.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/resend|sendgrid|postmark|mailgun|ses|nodemailer/i);
    expect(src).toContain("NoOpMailSender");
  });
});
