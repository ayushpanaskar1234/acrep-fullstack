-- Run once in the Supabase SQL Editor as the database owner.
-- The runtime acrep_app role has no UPDATE privilege on reviews.
-- This changes only the confirmed QA review comment; IDs and relationships stay intact.
BEGIN;
DO $$
DECLARE changed integer;
BEGIN
  UPDATE acrep.reviews
     SET comment = 'The drill was useful for furniture assembly, and pickup was straightforward.'
   WHERE id = 13
     AND resource_id = 11
     AND reviewer_id = 10
     AND comment = 'QA review'
     AND EXISTS (
       SELECT 1 FROM acrep.resources
        WHERE id = 11 AND name = 'Compact power drill' AND is_demo = TRUE
     );
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one confirmed QA review; changed % rows', changed;
  END IF;
END $$;
COMMIT;
