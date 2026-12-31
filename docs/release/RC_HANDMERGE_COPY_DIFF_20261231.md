# RC hand-merge copy diff — 2026-12-31

Riley fact-gate: **only the customer-visible strings listed under each file**.
These strings appear in the merged result and in **neither parent** of the KEEP-OURS conflict merge(s).
They are the wording the integration created (not copy that already lived on one side).

- Branch: `cursor/rc-integration-20261231`
- Head: see `cursor/rc-integration-20261231` (this file is on that branch)
- Base: `deploy-vercel` @ `b0dcedfd`
- Scope: 17 hand-merged files from the RC KEEP-OURS resolutions.
- Out of scope: tests, Prisma schema, generated client (no customer copy).
- Do not treat this as a full legal/SEO review of inherited parent copy.
- Gap pass (support page, `/api/health`, perf): customer-visible **new** strings are listed in `docs/release/RC_HANDMERGE_NEW_STRINGS_20261231.md`. Riley gates those lines.

## How to read this

For each file: the merge commit(s) that produced unique content, then **new wording** still present at HEAD.
If a section says “none”, the merge combined code/structure without inventing new user-facing sentences.

## `apps/web/components/ProPricing.tsx`

- Unique merge: `4098680a88` — rc: merge #722 Stripe test-mode Pro subscription billing
  - parents: `b94e2fb0c2` (ours / RC so far), `fc67174d79` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.
- Post-merge note (not new copy): public layout has no `SessionProvider`. Checkout now reads `/api/auth/session` only on Subscribe click. Headings/CTAs unchanged.

## `apps/web/__tests__/components/auth/UserMenu.test.tsx`

- Unique merge: `f541eeba50` — rc: merge #734 Pro dashboard onboarding mobile nav (parents `5edd4bf180`, `530b28fb38`)
- Customer-visible copy **created by the merge**: none (not a customer surface).

## `apps/web/app/(docs)/insights/page.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Unique merge: `e468f92f87` — rc: merge #731 funnel measurement contract
  - parents: `f541eeba50` (ours / RC so far), `72953ae06c` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.

## `apps/web/app/page.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Unique merge: `e468f92f87` — rc: merge #731 funnel measurement contract
  - parents: `f541eeba50` (ours / RC so far), `72953ae06c` (incoming)
- Customer-visible copy **created by the merge** (still at HEAD):
  - Limitations

    This label was not in either parent of the `#724` merge on this file. `#724` added Limitations to the homepage-local primary nav while keeping `#721`/`#735` home copy. The `/limitations` page and SiteHeader label already existed on a parent; only this homepage nav placement is merge-created.

## `apps/web/app/methodology/page.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Unique merge: `80877919e0` — rc: merge #733 model transparency (current GitHub head)
  - parents: `e468f92f87` (ours / RC so far), `b71ac357ad` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.

## `apps/web/app/(pro)/pro/model-transparency/page.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.

## `apps/web/app/about/page.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.

## `apps/web/app/contact/page.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.

## `apps/web/app/disclaimer/page.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.

## `apps/web/app/privacy/page.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.

## `apps/web/app/terms/page.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.

## `apps/web/app/record/[sport]/page.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.

## `apps/web/components/layout/SiteFooter.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.

## `apps/web/components/layout/SiteHeader.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.

## `apps/web/app/pricing/page.tsx`

- Unique merge: `01c59e1ae9` — rc: merge #724 public web SEO a11y CWV
  - parents: `80877919e0` (ours / RC so far), `53d8f8fb54` (incoming)
- Unique merge: `4098680a88` — rc: merge #722 Stripe test-mode Pro subscription billing
  - parents: `b94e2fb0c2` (ours / RC so far), `fc67174d79` (incoming)
- Customer-visible copy **created by the merge**: none. Structure/metadata/code was unioned; visible sentences already existed on at least one parent.

## `apps/web/prisma/schema.prisma`

- Unique merge: `f541eeba50` — rc: merge #734 Pro dashboard onboarding mobile nav (parents `5edd4bf180`, `530b28fb38`)
- Unique merge: `5edd4bf180` — rc: merge #729 account DB lifecycle (parents `8feaa29930`, `2f1e5ac3c9`)
- Unique merge: `4098680a88` — rc: merge #722 Stripe test-mode Pro subscription billing (parents `b94e2fb0c2`, `fc67174d79`)
- Customer-visible copy **created by the merge**: none (not a customer surface).

## `apps/web/src/generated/prisma/schema.prisma`

- Unique merge: `5edd4bf180` — rc: merge #729 account DB lifecycle (parents `8feaa29930`, `2f1e5ac3c9`)
- Customer-visible copy **created by the merge**: none (not a customer surface).
