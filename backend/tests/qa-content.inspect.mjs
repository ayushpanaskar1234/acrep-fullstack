// Read-only inventory of generated QA content. No credentials or hashes are selected.
import { pool } from '../src/db.js'
try {
  const queries = {
    users: `SELECT id, full_name, account_type, city, is_demo FROM acrep.users WHERE email LIKE 'qa\\_%@acrep.test' ESCAPE '\\' ORDER BY id`,
    resources: `SELECT r.id, r.owner_id, c.name AS category, r.name, r.description, r.address, r.is_demo, r.availability_status FROM acrep.resources r JOIN acrep.categories c ON c.id=r.category_id WHERE r.name ~* 'qa_[0-9]{10,}_[0-9a-f]+' OR r.description ~* 'qa_[0-9]{10,}_[0-9a-f]+|isolated qa|qa listing' OR r.owner_id IN (SELECT id FROM acrep.users WHERE email LIKE 'qa\\_%@acrep.test' ESCAPE '\\') ORDER BY r.id`,
    reviews: `SELECT id, resource_id, reviewer_id, comment FROM acrep.reviews WHERE comment ~* 'qa_[0-9]{10,}_[0-9a-f]+|qa review' ORDER BY id`,
    reports: `SELECT id, resource_id, reporter_id, reason, details FROM acrep.reports WHERE details ~* 'qa_[0-9]{10,}_[0-9a-f]+|qa report' ORDER BY id`,
    notifications: `SELECT id, user_id, type, message FROM acrep.notifications WHERE message ~* 'qa_[0-9]{10,}_[0-9a-f]+' ORDER BY id`,
  }
  const result = {}
  for (const [key, sql] of Object.entries(queries)) result[key] = (await pool.query(sql)).rows
  result.resourceNames = (await pool.query('SELECT r.id, r.name, c.name AS category FROM acrep.resources r JOIN acrep.categories c ON c.id=r.category_id ORDER BY r.id')).rows
  result.updateGrants = (await pool.query(`SELECT has_column_privilege(current_user,'acrep.resources','is_demo','UPDATE') AS resource_demo, has_column_privilege(current_user,'acrep.users','full_name','UPDATE') AS user_name, has_column_privilege(current_user,'acrep.users','is_demo','UPDATE') AS user_demo`)).rows[0]
  result.contentGrants = (await pool.query(`SELECT
    has_column_privilege(current_user,'acrep.resources','name','UPDATE') AS resource_name,
    has_column_privilege(current_user,'acrep.resources','description','UPDATE') AS resource_description,
    has_column_privilege(current_user,'acrep.reviews','comment','UPDATE') AS review_comment,
    has_column_privilege(current_user,'acrep.reports','details','UPDATE') AS report_details,
    has_column_privilege(current_user,'acrep.notifications','message','UPDATE') AS notification_message`)).rows[0]
  console.log(JSON.stringify(result))
} catch (error) { console.error(JSON.stringify({ failed: true, code: error.code || error.name })); process.exitCode = 1 }
finally { await pool.end() }
