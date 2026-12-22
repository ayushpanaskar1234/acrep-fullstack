// Read-only database audit. Prints counts and privilege booleans, never credentials.
import { pool } from '../src/db.js'
try {
  const { rows: [data] } = await pool.query(`SELECT
    (SELECT COUNT(*) FROM users WHERE is_demo=TRUE) AS demo_users,
    (SELECT COUNT(*) FROM resources WHERE is_demo=TRUE) AS demo_resources,
    (SELECT COUNT(*) FROM users WHERE email LIKE 'qa\\_%@acrep.test' ESCAPE '\\') AS qa_users,
    (SELECT COUNT(*) FROM users WHERE email LIKE 'qa\\_%@acrep.test' ESCAPE '\\' AND role='admin') AS qa_admins,
    (SELECT COUNT(*) FROM bookings b JOIN resources r ON r.id=b.resource_id WHERE r.owner_id=b.borrower_id) AS own_resource_bookings,
    (SELECT COUNT(*) FROM payments p JOIN bookings b ON b.id=p.booking_id WHERE p.payer_id<>b.borrower_id OR p.amount<>b.total_amount) AS invalid_payments,
    (SELECT COUNT(*) FROM reviews v JOIN bookings b ON b.id=v.booking_id WHERE v.reviewer_id<>b.borrower_id OR v.resource_id<>b.resource_id OR b.status<>'Completed') AS invalid_reviews,
    (SELECT COUNT(*) FROM bookings a JOIN bookings b ON a.id<b.id AND a.resource_id=b.resource_id AND a.start_at<b.end_at AND a.end_at>b.start_at WHERE a.status IN ('Pending','Approved') AND b.status IN ('Pending','Approved')) AS active_overlap_pairs,
    (SELECT COUNT(*) FROM (SELECT booking_id FROM payments WHERE status IN ('Paid','Pending') GROUP BY booking_id HAVING COUNT(*)>1) x) AS duplicate_active_payments`)
  const { rows: [grants] } = await pool.query(`SELECT
    has_table_privilege(current_user,'acrep.categories','SELECT') AS category_read,
    has_table_privilege(current_user,'acrep.categories','INSERT') AS category_insert,
    has_table_privilege(current_user,'acrep.users','DELETE') AS user_delete,
    has_column_privilege(current_user,'acrep.users','role','UPDATE') AS user_role_update,
    has_schema_privilege(current_user,'acrep','CREATE') AS schema_create`)
  const client = await pool.connect()
  const clientTls = { encrypted: client.connection.stream.encrypted === true, authorized: client.connection.stream.authorized === true }
  client.release()
  console.log(JSON.stringify({ data, grants, clientTls }))
} catch (e) { console.log(JSON.stringify({ failed: true, code: e.code || e.name })); process.exitCode=1 }
finally { await pool.end() }
