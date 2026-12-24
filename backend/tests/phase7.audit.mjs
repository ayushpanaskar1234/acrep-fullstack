// Read-only Supabase integrity, privilege, and TLS audit. Outputs aggregate counts only.
import { pool } from '../src/db.js'

const client = await pool.connect()
try {
  const checks = {
    counts: `SELECT (SELECT count(*) FROM acrep.users) users,
      (SELECT count(*) FROM acrep.resources) resources,
      (SELECT count(*) FROM acrep.bookings) bookings,
      (SELECT count(*) FROM acrep.payments) payments,
      (SELECT count(*) FROM acrep.reviews) reviews,
      (SELECT count(*) FROM acrep.notifications) notifications`,
    privileges: `SELECT current_user AS runtime_role,
      has_column_privilege(current_user,'acrep.users','role','INSERT') role_insert,
      has_column_privilege(current_user,'acrep.users','role','UPDATE') role_update,
      has_table_privilege(current_user,'acrep.users','DELETE') user_delete,
      has_schema_privilege(current_user,'acrep','CREATE') schema_create`,
    integrity: `SELECT
      (SELECT count(*) FROM acrep.bookings b JOIN acrep.resources r ON r.id=b.resource_id WHERE b.borrower_id=r.owner_id) self_bookings,
      (SELECT count(*) FROM acrep.payments p JOIN acrep.bookings b ON b.id=p.booking_id WHERE p.payer_id<>b.borrower_id OR p.amount<>b.total_amount) invalid_payments,
      (SELECT count(*) FROM acrep.reviews v JOIN acrep.bookings b ON b.id=v.booking_id WHERE v.reviewer_id<>b.borrower_id OR v.resource_id<>b.resource_id OR b.status<>'Completed') invalid_reviews,
      (SELECT count(*) FROM (SELECT booking_id FROM acrep.payments WHERE status IN ('Paid','Pending') GROUP BY booking_id HAVING count(*)>1) x) duplicate_payments,
      (SELECT count(*) FROM acrep.bookings a JOIN acrep.bookings b ON a.id<b.id AND a.resource_id=b.resource_id AND a.status IN ('Pending','Approved') AND b.status IN ('Pending','Approved') AND a.start_at<b.end_at AND b.start_at<a.end_at) active_overlaps`,
    cleanup: `SELECT
      (SELECT count(*) FROM acrep.users WHERE id IN (14,15,16,17)) phase5_accounts,
      (SELECT count(*) FROM acrep.notifications WHERE user_id IN (14,15,16,17)) phase5_notifications,
      (SELECT count(*) FROM acrep.reviews WHERE id=13 AND resource_id=11 AND reviewer_id=10 AND comment='QA review') qa_review_comment`,
  }
  const output = {}
  for (const [name, sql] of Object.entries(checks)) output[name] = (await client.query(sql)).rows[0]
  output.tls = { encrypted: client.connection.stream.encrypted === true, certificate_authorized: client.connection.stream.authorized === true }
  console.log(JSON.stringify(output))
} finally { client.release(); await pool.end() }
