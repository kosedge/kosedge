/**
 * Draft privacy copy for counsel review. Not a live privacy policy.
 * Do not treat this as legal advice. /privacy remains the public policy surface
 * (owned by the legal brief) and is not edited by this waitlist draft.
 */

export const WAITLIST_PRIVACY_NOTICE_HEADING =
  "Privacy notice (draft — counsel review)";

export const WAITLIST_PRIVACY_NOTICE_SHORT =
  "We collect your email (and optional name) only to notify you when Kos Edge paid access opens, and only after you confirm via a follow-up email (double opt-in). Founding-member interest is optional and is not a purchase. We do not sell this information. You can ask us to delete it at any time.";

export const WAITLIST_PRIVACY_NOTICE_FULL = [
  "Controller: Kos Edge Analytics (kosedge.com).",
  "What we collect: email address; optional name; optional founding-member interest (yes/no); consent timestamp; a hashed confirmation token. Rate-limit keys may briefly include IP and user-agent in memory. We do not collect payment data on this form.",
  "Why: to record launch interest, send a one-time confirmation (when email is enabled), and later send launch / founding-member notices you opted into. Legal bases contemplated: consent (GDPR Art. 6(1)(a); CASL / CAN-SPAM commercial email).",
  "Double opt-in: a signup stays pending until the confirmation link/token is used. Unconfirmed records are designed to expire (proposed: 30 days).",
  "Founding-member interest: a preference flag only. It is not a contract, reservation, or charge.",
  "Sharing: no sale; no advertising networks; no third-party marketing lists. Future transactional email (when approved) would use a processor under a DPA.",
  "Retention (proposed): pending 30 days then delete; confirmed until unsubscribe or deletion request, then 30 days. This draft stores records in an in-memory mock only — nothing is written to a production database.",
  "Your rights: access, correction, deletion, withdraw consent, unsubscribe. Contact: privacy requests via the public Contact page.",
  "This draft does not send email and does not write to production storage. Copy is for counsel review before any live capture.",
].join(" ");

export const WAITLIST_CONSENT_LABEL =
  "I agree to be contacted about Kos Edge launch access and (if I opted in) founding-member information. I can unsubscribe at any time.";

export const WAITLIST_FOUNDING_MEMBER_LABEL =
  "I'm interested in founding-member access (interest only — no purchase, no obligation, no price on this form).";

export const WAITLIST_GENERIC_JOIN_MESSAGE =
  "If that address is new, it is on the waitlist as pending confirmation. When email sending is enabled, we will send a confirmation link. Check spam if you expected mail.";

export const WAITLIST_GENERIC_CONFIRM_MESSAGE =
  "If that confirmation is valid, you are confirmed. Thank you.";

export const WAITLIST_CLOSED_MESSAGE =
  "The waitlist is not open yet. Check back at launch.";
