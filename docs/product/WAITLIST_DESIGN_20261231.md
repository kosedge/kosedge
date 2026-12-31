# Waitlist and founding-member capture — design draft

**Date:** 2026-12-31  
**Status:** DRAFT — not live, not in public navigation, feature flag off  
**Owner surface:** launch interest capture (paid subscription prep)  
**This document is not legal advice.** Privacy copy below is for counsel review.

## Purpose

Capture email interest for the Kos Edge paid launch and an optional
founding-member preference **without** charging, creating accounts, sending
email, or writing to a production database.

This PR is a design + implementation draft behind a fail-closed flag so product,
counsel, and ops can review the contract before any public mount.

## Non-goals (this draft)

- No public page and no nav link (`SiteHeader`, `SiteFooter`, home).
- No production DB / Prisma / Redis writes.
- No email sends (no provider SDK, no SMTP, no HTTP to a mail API).
- No Stripe / checkout / prices on the form.
- No change to `/privacy`, `/terms`, `/pricing`, or trust pages.
- No edge-board, NFL, or CFB public-number flag changes.
- `NFL_EDGE_BOARD_PUBLIC_ENABLED` and `CFB_EDGE_BOARD_PUBLIC_ENABLED` stay false.

## Owner decisions (exact choices)

These are locked for this draft. Changing one is a product/counsel decision, not
an implementation tweak.

| ID  | Decision            | Exact choice                                                                                                                                                                                |
| --- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Ship gate           | Hardcoded `WAITLIST_CAPTURE_ENABLED = false` in `apps/web/lib/waitlist/flags.ts`.                                                                                                           |
| D2  | Env gate            | Server `WAITLIST_CAPTURE_ENABLED` must be the exact string `"true"` (trim, case-insensitive) **and** D1 must be true. Unset / `1` / `yes` / `on` / garbage stay off.                        |
| D3  | Client env          | `NEXT_PUBLIC_WAITLIST_CAPTURE_ENABLED` **never** enables the API. UI-only if used later.                                                                                                    |
| D4  | Public mount        | **No** `/waitlist` page. Form is `WaitlistCaptureForm` with `enabled` default **false**. Not added to public navigation.                                                                    |
| D5  | Storage             | `WaitlistStore` interface + `MemoryWaitlistStore` only. Process-local. Lost on restart. No Prisma.                                                                                          |
| D6  | Mail                | `WaitlistMailer` + `NoopWaitlistMailer` only. Records a hashed confirmation _intent_. Never sends. Token is not kept in the outbox.                                                         |
| D7  | Double opt-in       | Join creates `status: "pending"` + SHA-256 token hash. Confirm is `POST /api/waitlist/confirm` (GET also accepted for a future email link). Raw token is **never** returned in an API body. |
| D8  | Founding member     | Optional boolean `foundingMemberInterest`. Interest signal only. No price, no cap, no reservation, no checkout.                                                                             |
| D9  | Enumeration         | Duplicate email returns the **same 200** generic message as a new join. No “already registered.”                                                                                            |
| D10 | Honeypot            | Hidden `company` field. If filled: 200 generic success, **no store write**.                                                                                                                 |
| D11 | Rate limit          | Waitlist-local: **5** join/confirm attempts per client key per **10 minutes**. Key = IP + User-Agent (no `Authorization`). Does not change `lib/security/rate-limit.ts`.                    |
| D12 | Closed API          | Flag off → **404** `{ code: "NOT_FOUND" }` for `/api/waitlist` and `/api/waitlist/confirm`.                                                                                                 |
| D13 | Privacy policy page | **Do not edit** `/privacy`. Draft notice lives on the form + this doc for counsel.                                                                                                          |
| D14 | Logging             | Do not log raw email, name, or confirmation token. Mailer outbox stores email SHA-256 only.                                                                                                 |

## Surfaces

| Surface        | Path                                          | Live in this draft?    |
| -------------- | --------------------------------------------- | ---------------------- |
| Form component | `apps/web/components/WaitlistCaptureForm.tsx` | Code only; not mounted |
| Join API       | `POST /api/waitlist`                          | 404 unless D1+D2       |
| Confirm API    | `POST`/`GET /api/waitlist/confirm`            | 404 unless D1+D2       |
| Store          | `apps/web/lib/waitlist/store.ts`              | In-memory mock         |
| Mailer         | `apps/web/lib/waitlist/mailer.ts`             | Noop                   |
| Flag           | `apps/web/lib/waitlist/flags.ts`              | Off                    |

## Form contract

Fields:

- `email` (required, trimmed, lowercased, max 254)
- `name` (optional, max 100)
- `foundingMemberInterest` (boolean, default false)
- `consent` (must be `true`)
- `company` (honeypot, must be empty)
- `source` (optional, max 64; component default `"component"`)

Client default: `enabled={false}` renders closed copy and does not `fetch`.

## Double opt-in (designed, not sent)

```
visitor  --POST /api/waitlist-->  pending row + token hash
noop mailer records hashed intent (no send)
visitor  --POST /api/waitlist/confirm { token }-->  status=confirmed
```

When email is later approved:

1. Replace `NoopWaitlistMailer` with a processor-backed mailer under a DPA.
2. Email contains a confirm URL to `/api/waitlist/confirm?token=…` (or a future
   branded page that POSTs the token).
3. Do not put the raw token in logs, analytics, or the JSON join response.
4. Unconfirmed rows: proposed TTL **30 days**, then delete.

## Founding-member product (interest only)

- Checkbox copy: interest, no purchase, no obligation, no price on this form.
- Pricing, caps, and billing belong to the pricing/Stripe briefs — not this one.
- Confirmed + `foundingMemberInterest=true` is a preference for a later invite.
- This flag is **not** entitlement and **not** a subscription.

## Rate limit

| Knob     | Value                                                                             |
| -------- | --------------------------------------------------------------------------------- |
| Points   | 5                                                                                 |
| Window   | 10 minutes                                                                        |
| Key      | `cf-connecting-ip` \|\| `x-real-ip` \|\| first `x-forwarded-for` + UA (120 chars) |
| Store    | in-memory `Map`                                                                   |
| Response | HTTP 429, `code: RATE_LIMIT_EXCEEDED`, `Retry-After`                              |

Global `/api/*` proxy limiter still applies when the flag is on; this is an extra
stricter bucket for abuse of the join form.

## Storage interface (swap point)

`WaitlistStore`:

- `findByEmail`
- `findByTokenHash`
- `insert`
- `markConfirmed`

Future durable backend (Postgres, etc.) must implement this interface. It is
**not** implemented here. Do not add Prisma models in this draft.

## Privacy copy — counsel review

**Heading:** Privacy notice (draft — counsel review)

**Short (on-form):**

> We collect your email (and optional name) only to notify you when Kos Edge
> paid access opens, and only after you confirm via a follow-up email (double
> opt-in). Founding-member interest is optional and is not a purchase. We do
> not sell this information. You can ask us to delete it at any time.

**Full draft (source of truth in `apps/web/lib/waitlist/privacy.ts`):**

- **Controller:** Kos Edge Analytics (kosedge.com).
- **What we collect:** email address; optional name; optional founding-member
  interest (yes/no); consent timestamp; a hashed confirmation token. Rate-limit
  keys may briefly include IP and user-agent in memory. We do not collect
  payment data on this form.
- **Why:** to record launch interest, send a one-time confirmation (when email
  is enabled), and later send launch / founding-member notices the person opted
  into. Legal bases contemplated: consent (GDPR Art. 6(1)(a); CASL / CAN-SPAM
  commercial email).
- **Double opt-in:** a signup stays pending until the confirmation link/token
  is used. Unconfirmed records are designed to expire (proposed: 30 days).
- **Founding-member interest:** a preference flag only. It is not a contract,
  reservation, or charge.
- **Sharing:** no sale; no advertising networks; no third-party marketing
  lists. Future transactional email (when approved) would use a processor under
  a DPA.
- **Retention (proposed):** pending 30 days then delete; confirmed until
  unsubscribe or deletion request, then 30 days. This draft stores records in
  an in-memory mock only — nothing is written to a production database.
- **Rights:** access, correction, deletion, withdraw consent, unsubscribe.
  Contact: privacy requests via the public Contact page.
- **Honesty of this draft:** no email is sent; no production storage.

Counsel should specifically rule on: (1) consent wording, (2) CASL/CAN-SPAM
double opt-in timing, (3) whether IP/UA for rate limit is personal data that
must appear in the public `/privacy` policy before launch, (4) retention, (5)
whether founding-member interest is marketing or transactional.

## Enablement checklist (not this PR)

1. Counsel signs off on privacy copy; legal brief updates `/privacy` if needed.
2. Choose a durable `WaitlistStore` (not in-memory).
3. Choose a mailer processor + DPA; implement send of confirm + unsubscribe.
4. Flip `WAITLIST_CAPTURE_ENABLED` constant to `true` in a dedicated PR.
5. Set server env `WAITLIST_CAPTURE_ENABLED=true` on Vercel preview/prod.
6. Mount `WaitlistCaptureForm enabled` on an approved page; add nav only if
   product asks.
7. Keep NFL/CFB public boards closed until their own CLEAR.

## Rollback

Leave D1 false (current). API stays 404. Component stays unmounted. No data
to purge in production because nothing durable was written.

## Tests

- Flag off by default; env aliases do not open it.
- Join validation (email, consent, name length, honeypot).
- Rate limit (5 then block; key isolation; window reset).
- In-memory store + confirm; duplicate email; no raw token stored.
- API 404 when flagged off; 400 invalid; 429 after 5; no `fetch` from handler.
- Form closed by default; privacy copy when enabled.
- Nav isolation (header/footer/home).
- Source scan: no prisma / redis / stripe / email SDK imports.
