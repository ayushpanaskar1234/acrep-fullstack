-- READ ONLY. Run this single SELECT in the Supabase SQL Editor and share its result.
-- No password hashes, API keys, JWT secrets, or connection URLs are selected.
-- Only the four previously tagged Phase 5 accounts and exact review ID 13 are detailed.
WITH qa_accounts AS (
  SELECT u.id, u.full_name, u.email, u.account_type, u.role,
         u.is_demo, u.is_active, u.created_at,
         (SELECT count(*) FROM acrep.resources r WHERE r.owner_id = u.id) AS owned_resources,
         (SELECT count(*) FROM acrep.bookings b WHERE b.borrower_id = u.id) AS borrowed_bookings,
         (SELECT count(*) FROM acrep.payments p WHERE p.payer_id = u.id) AS payments,
         (SELECT count(*) FROM acrep.reviews v WHERE v.reviewer_id = u.id) AS reviews,
         (SELECT count(*) FROM acrep.notifications n WHERE n.user_id = u.id) AS notifications,
         (SELECT count(*) FROM acrep.favourites f WHERE f.user_id = u.id) AS favourites,
         (SELECT count(*) FROM acrep.reports rp WHERE rp.reporter_id = u.id) AS reports
    FROM acrep.users u
   WHERE u.id IN (14, 15, 16, 17)
),
qa_notifications AS (
  SELECT n.id, n.user_id, n.type, n.message, n.link, n.created_at,
         (n.message ILIKE '%Phase 5%'
          OR n.message ILIKE '%Neighbourhood drill kit%') AS matches_expected_test_text
    FROM acrep.notifications n
   WHERE n.user_id IN (14, 15, 16, 17)
),
review_artifact AS (
  SELECT v.id, v.booking_id, v.resource_id, v.reviewer_id,
         v.rating, v.comment, v.created_at,
         r.name AS resource_name, r.is_demo AS resource_is_demo,
         b.borrower_id AS booking_borrower_id, b.status AS booking_status
    FROM acrep.reviews v
    JOIN acrep.resources r ON r.id = v.resource_id
    JOIN acrep.bookings b ON b.id = v.booking_id
   WHERE v.id = 13 AND v.resource_id = 11 AND v.reviewer_id = 10
)
SELECT jsonb_pretty(jsonb_build_object(
  'accounts', (SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.id), '[]'::jsonb)
                 FROM qa_accounts a),
  'notifications', (SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n.user_id, n.id), '[]'::jsonb)
                      FROM qa_notifications n),
  'review_artifact', (SELECT coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.id), '[]'::jsonb)
                        FROM review_artifact v),
  'counts', jsonb_build_object(
    'accounts', (SELECT count(*) FROM qa_accounts),
    'notifications', (SELECT count(*) FROM qa_notifications),
    'unexpected_notification_text',
      (SELECT count(*) FROM qa_notifications WHERE NOT matches_expected_test_text),
    'review_artifact', (SELECT count(*) FROM review_artifact)
  )
)) AS cleanup_preview;
