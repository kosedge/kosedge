import "server-only";

/**
 * Draft mail port. Production must not import a paid provider SDK here.
 * The default implementation is a no-op: it records the payload in-process
 * for tests and never delivers.
 */
export type MailMessage = {
  to: string;
  subject: string;
  text: string;
};

export interface MailSender {
  send(message: MailMessage): Promise<void>;
}

export class NoOpMailSender implements MailSender {
  readonly delivered: MailMessage[] = [];

  async send(message: MailMessage): Promise<void> {
    this.delivered.push({
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
  }
}

const defaultNoOp = new NoOpMailSender();

/** Always the in-process no-op until an owner wires a real provider. */
export function getMailSender(): MailSender {
  return defaultNoOp;
}

export const EXISTING_ACCOUNT_NOTICE_SUBJECT = "Your Kos Edge account";
export const EXISTING_ACCOUNT_NOTICE_TEXT =
  "An account already exists for this email. Sign in or reset your password.";

/** Queue an existing-account notice through the current (no-op) adapter. */
export async function queueExistingAccountNotice(email: string): Promise<void> {
  await getMailSender().send({
    to: email,
    subject: EXISTING_ACCOUNT_NOTICE_SUBJECT,
    text: EXISTING_ACCOUNT_NOTICE_TEXT,
  });
}

export function resetNoOpMailSenderForTests(): void {
  defaultNoOp.delivered.length = 0;
}
