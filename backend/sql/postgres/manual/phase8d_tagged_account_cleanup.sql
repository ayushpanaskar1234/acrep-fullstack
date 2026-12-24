-- Phase 8D manual cleanup. Run in Supabase SQL Editor only after reviewing
-- the exact tagged users and notifications in PHASE8D_FINAL_REPORT.md.
-- The restricted application role has no permission to delete users.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE acrep.users, acrep.resources, acrep.bookings, acrep.payments,
  acrep.reviews, acrep.notifications, acrep.favourites, acrep.reports
  IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  affected integer;
BEGIN
  IF (SELECT count(*) FROM acrep.users WHERE
      (id = 19 AND email = 'phase8d_1798138759312_1a64df_owner@acrep.test' AND full_name = 'Phase 8D owner test') OR
      (id = 20 AND email = 'phase8d_1798138759312_1a64df_borrower@acrep.test' AND full_name = 'Phase 8D borrower test')) <> 2
    THEN RAISE EXCEPTION 'Tagged account identity guard failed'; END IF;
  IF (SELECT count(*) FROM acrep.notifications WHERE (id,user_id) IN
      (VALUES (33,19),(34,20),(35,19),(36,20),(37,20),(38,19))) <> 6
    OR (SELECT count(*) FROM acrep.notifications WHERE user_id IN (19,20)) <> 6
    THEN RAISE EXCEPTION 'Tagged notification guard failed'; END IF;
  IF EXISTS (SELECT 1 FROM acrep.resources WHERE owner_id IN (19,20))
    OR EXISTS (SELECT 1 FROM acrep.bookings WHERE borrower_id IN (19,20))
    OR EXISTS (SELECT 1 FROM acrep.payments WHERE payer_id IN (19,20))
    OR EXISTS (SELECT 1 FROM acrep.reviews WHERE reviewer_id IN (19,20))
    OR EXISTS (SELECT 1 FROM acrep.favourites WHERE user_id IN (19,20))
    OR EXISTS (SELECT 1 FROM acrep.reports WHERE reporter_id IN (19,20))
    THEN RAISE EXCEPTION 'Tagged users have unexpected linked records'; END IF;

  DELETE FROM acrep.notifications WHERE (id,user_id) IN
    (VALUES (33,19),(34,20),(35,19),(36,20),(37,20),(38,19));
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 6 THEN RAISE EXCEPTION 'Notification deletion count mismatch'; END IF;

  DELETE FROM acrep.users WHERE
    (id = 19 AND email = 'phase8d_1798138759312_1a64df_owner@acrep.test') OR
    (id = 20 AND email = 'phase8d_1798138759312_1a64df_borrower@acrep.test');
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 2 THEN RAISE EXCEPTION 'Account deletion count mismatch'; END IF;
END $$;
COMMIT;
