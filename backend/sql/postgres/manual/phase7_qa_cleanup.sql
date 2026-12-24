-- OWNER-ONLY, DESTRUCTIVE: run manually only after approving the read-only preview.
-- Deletes exactly four tagged Phase 5 accounts and their 16 exact private notifications.
-- Corrects only the text of review 13; its ID, rating and relationships remain intact.
-- Email MD5 values are exact-identity guards for disposable QA email addresses,
-- not password hashes or security controls. No email addresses appear in this file.
-- Any failed guard rolls back the entire transaction. Do not also run qa_review_comment.sql.
BEGIN;
DO $$
DECLARE affected integer;
BEGIN
  -- Hold these user rows until COMMIT. FK inserts referring to them must wait,
  -- so new linked records cannot appear between the checks and DELETE.
  PERFORM 1 FROM acrep.users WHERE id IN (14,15,16,17) FOR UPDATE;
  PERFORM 1 FROM acrep.resources WHERE id = 11 FOR SHARE;
  IF (SELECT count(*) FROM acrep.users
      WHERE (id, full_name, account_type, is_demo, is_active, role, md5(email)) IN (
        (14,'Phase 5 Test owner','Owner',false,true,'user','46b78e89d0d6133c216386f357276731'),
        (15,'Phase 5 Test borrower','Borrower',false,true,'user','534b70e24ad89931bd1d35fd1650743f'),
        (16,'Phase 5 Browser Tester','Owner',false,true,'user','de01b45f54a05ce0fe5738e67b8ac1a6'),
        (17,'Phase 5 Browser Borrower','Borrower',false,true,'user','b58493c7eb1b8623f7c634dd5b2270ac'))) <> 4 THEN
    RAISE EXCEPTION 'Phase 5 account identity check failed';
  END IF;
  IF EXISTS (SELECT 1 FROM acrep.resources WHERE owner_id IN (14,15,16,17))
    OR EXISTS (SELECT 1 FROM acrep.bookings WHERE borrower_id IN (14,15,16,17))
    OR EXISTS (SELECT 1 FROM acrep.payments WHERE payer_id IN (14,15,16,17))
    OR EXISTS (SELECT 1 FROM acrep.reviews WHERE reviewer_id IN (14,15,16,17))
    OR EXISTS (SELECT 1 FROM acrep.favourites WHERE user_id IN (14,15,16,17))
    OR EXISTS (SELECT 1 FROM acrep.reports WHERE reporter_id IN (14,15,16,17)) THEN
    RAISE EXCEPTION 'Phase 5 accounts now have linked records; cleanup stopped';
  END IF;
  IF (SELECT count(*) FROM acrep.notifications WHERE user_id IN (14,15,16,17)) <> 16
    OR EXISTS (SELECT 1 FROM acrep.notifications n WHERE n.user_id IN (14,15,16,17)
      AND (n.id,n.user_id) NOT IN (VALUES
        (16,14),(18,14),(21,14),(22,14),(24,14),(25,14),
        (17,15),(19,15),(20,15),(23,15),
        (26,16),(28,16),(31,16),
        (27,17),(29,17),(30,17)))
    OR EXISTS (SELECT 1 FROM acrep.notifications WHERE user_id IN (14,15,16,17)
      AND message NOT ILIKE '%Phase 5%' AND message NOT ILIKE '%Neighbourhood drill kit%') THEN
    RAISE EXCEPTION 'Phase 5 notification set changed; cleanup stopped';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM acrep.reviews v
      JOIN acrep.resources r ON r.id=v.resource_id
      JOIN acrep.bookings b ON b.id=v.booking_id
      WHERE v.id=13 AND v.booking_id=39 AND v.resource_id=11
        AND v.reviewer_id=10 AND b.borrower_id=10 AND b.status='Completed'
        AND v.rating=5 AND v.comment='QA review'
        AND r.name='Compact power drill' AND r.is_demo=TRUE) THEN
    RAISE EXCEPTION 'QA review identity check failed; cleanup stopped';
  END IF;
  DELETE FROM acrep.notifications WHERE (id,user_id) IN (VALUES
    (16,14),(18,14),(21,14),(22,14),(24,14),(25,14),
    (17,15),(19,15),(20,15),(23,15),
    (26,16),(28,16),(31,16),
    (27,17),(29,17),(30,17));
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 16 THEN RAISE EXCEPTION 'Expected 16 notifications, removed %', affected; END IF;
  DELETE FROM acrep.users WHERE id IN (14,15,16,17);
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 4 THEN RAISE EXCEPTION 'Expected 4 users, removed %', affected; END IF;
  UPDATE acrep.reviews
     SET comment = 'The drill was useful for furniture assembly, and pickup was straightforward.'
   WHERE id=13 AND booking_id=39 AND resource_id=11 AND reviewer_id=10
     AND rating=5 AND comment='QA review';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'Expected one QA review text correction, changed %', affected; END IF;
END $$;
COMMIT;
