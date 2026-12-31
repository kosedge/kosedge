# Auth email case-fold — future unique index

**Do not run this against production or the restored database from this
change.** It is a future owner-run migration after the DB restore.

## Why

Read-path lookup is `lower(email) = lower($1)` (parameterized, no `LIKE`).
Postgres `UNIQUE (email)` is case-sensitive, so legacy rows can still differ
only by case (`Pat@x` and `pat@x`). Until a unique index exists on
`lower(email)`, the app **fails closed** when that query returns two or more
rows: sign-in returns null (after the dummy bcrypt compare), register returns
the same 202 as a new email, forgot-password and resend-verification take the
unknown-email path.

New accounts continue to store `normalizeAccountEmail` (lowercased) emails.

## Future migration (owner, after restore)

1. Inventory case-duplicates:

   ```sql
   SELECT lower(email) AS folded, count(*) AS n, array_agg(id) AS ids
   FROM "User"
   GROUP BY lower(email)
   HAVING count(*) > 1;
   ```

2. Resolve each group (keep one account, merge or disable the rest). This
   step is data-dependent and is **not** automated here.

3. Add a unique index on the folded email:

   ```sql
   CREATE UNIQUE INDEX CONCURRENTLY user_email_lower_uidx
     ON "User" (lower(email));
   ```

4. Confirm the app still uses `findUsersByEmailCaseFolded` (or equivalent
   `lower(email) = lower($1)`). Do not switch back to Prisma
   `mode: "insensitive"` (ILIKE wildcards, Prisma #20318 / #10810).

No Prisma migration is checked in with this document. Do not `migrate deploy`
this from CI or an agent session.
