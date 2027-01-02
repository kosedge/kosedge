SET lock_timeout = '5s';

-- Retention tables -> User foreign keys (ON DELETE CASCADE), so account
-- deletion removes a user's watchlist, alert rules and retention prefs.
-- 20261231190000_retention_p4 created these tables without an FK to "User".
--
-- Pre-check: if any retention row belongs to a userId that is not in "User",
-- this migration stops with an error and changes nothing. It never deletes
-- rows silently. Resolve orphans deliberately, then re-run.

DO $$
DECLARE
  orphans bigint;
BEGIN
  SELECT
    (SELECT count(*) FROM "RetentionWatchlistItem" r WHERE NOT EXISTS (SELECT 1 FROM "User" u WHERE u."id" = r."userId"))
  + (SELECT count(*) FROM "RetentionAlertRule" r WHERE NOT EXISTS (SELECT 1 FROM "User" u WHERE u."id" = r."userId"))
  + (SELECT count(*) FROM "UserRetentionPrefs" r WHERE NOT EXISTS (SELECT 1 FROM "User" u WHERE u."id" = r."userId"))
  INTO orphans;
  IF orphans > 0 THEN
    RAISE EXCEPTION 'retention_user_fk: % retention row(s) reference a missing User; resolve before adding foreign keys', orphans;
  END IF;
END $$;

-- AddForeignKey
ALTER TABLE "RetentionWatchlistItem" ADD CONSTRAINT "RetentionWatchlistItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetentionAlertRule" ADD CONSTRAINT "RetentionAlertRule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRetentionPrefs" ADD CONSTRAINT "UserRetentionPrefs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
