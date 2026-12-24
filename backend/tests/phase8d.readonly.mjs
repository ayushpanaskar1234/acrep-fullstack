// Read-only production-data audit. Run from backend; never prints credentials or account details.
import { pool } from '../src/db.js'

try {
  const { rows: [result] } = await pool.query(`SELECT
    (SELECT COUNT(*) FROM users WHERE is_demo = TRUE) AS demo_users,
    (SELECT COUNT(*) FROM resources WHERE is_demo = TRUE) AS demo_resources,
    (SELECT COUNT(*) FROM bookings) AS bookings,
    (SELECT COUNT(*) FROM payments) AS payments,
    (SELECT COUNT(*) FROM reviews) AS reviews,
    (SELECT COUNT(*) FROM notifications) AS notifications,
    (SELECT COUNT(*) FROM bookings b JOIN users u ON u.id = b.borrower_id
      WHERE u.is_demo = TRUE AND b.status = 'Approved' AND b.reminder_sent = FALSE
      AND b.start_at > now() AND b.start_at <= now() + INTERVAL '25 hours') AS near_due_demo_reminders,
    (SELECT COUNT(*) FROM resources r LEFT JOIN users u ON u.id = r.owner_id WHERE u.id IS NULL) AS orphan_resources,
    (SELECT COUNT(*) FROM bookings b LEFT JOIN resources r ON r.id = b.resource_id WHERE r.id IS NULL) AS orphan_bookings,
    (SELECT COUNT(*) FROM payments p LEFT JOIN bookings b ON b.id = p.booking_id WHERE b.id IS NULL) AS orphan_payments,
    (SELECT COUNT(*) FROM reviews v LEFT JOIN bookings b ON b.id = v.booking_id WHERE b.id IS NULL) AS orphan_reviews,
    (SELECT COUNT(*) FROM payments p JOIN bookings b ON b.id=p.booking_id
      WHERE p.amount<>b.total_amount OR p.payer_id<>b.borrower_id) AS invalid_payments,
    (SELECT COUNT(*) FROM reviews v JOIN bookings b ON b.id=v.booking_id
      WHERE v.reviewer_id<>b.borrower_id OR v.resource_id<>b.resource_id OR b.status<>'Completed') AS invalid_reviews,
    (SELECT COUNT(*) FROM bookings a JOIN bookings b ON a.resource_id=b.resource_id AND a.id<b.id
      WHERE a.status IN ('Pending','Approved') AND b.status IN ('Pending','Approved')
      AND a.start_at<b.end_at AND b.start_at<a.end_at) AS active_overlaps,
    (SELECT COUNT(*) FROM resources WHERE id=18) AS tagged_resource_remaining,
    (SELECT COUNT(*) FROM bookings WHERE id=48) AS tagged_booking_remaining,
    (SELECT COUNT(*) FROM payments WHERE id=40) AS tagged_payment_remaining,
    (SELECT COUNT(*) FROM reviews WHERE id=18) AS tagged_review_remaining`)
  console.log(JSON.stringify(result))
  const { rows: taggedUsers } = await pool.query("SELECT id FROM acrep.users WHERE id IN (19,20) AND email LIKE 'phase8d\\_1798138759312\\_1a64df\\_%@acrep.test' ESCAPE '\\' ORDER BY id")
  const { rows: taggedNotifications } = await pool.query('SELECT id, user_id FROM acrep.notifications WHERE user_id IN (19,20) ORDER BY id')
  const { rows: [taggedLinks] } = await pool.query(`SELECT
    (SELECT COUNT(*) FROM acrep.resources WHERE owner_id IN (19,20)) AS resources,
    (SELECT COUNT(*) FROM acrep.bookings WHERE borrower_id IN (19,20)) AS bookings,
    (SELECT COUNT(*) FROM acrep.payments WHERE payer_id IN (19,20)) AS payments,
    (SELECT COUNT(*) FROM acrep.reviews WHERE reviewer_id IN (19,20)) AS reviews,
    (SELECT COUNT(*) FROM acrep.favourites WHERE user_id IN (19,20)) AS favourites,
    (SELECT COUNT(*) FROM acrep.reports WHERE reporter_id IN (19,20)) AS reports`)
  console.log(JSON.stringify({ taggedUserIds: taggedUsers.map((x) => x.id), taggedNotifications, taggedLinks }))
} finally { await pool.end() }
