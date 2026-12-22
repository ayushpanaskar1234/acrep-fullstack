// One-time, guarded conversion of confirmed Phase 3 QA content into demo content.
// Preserves IDs, relationships, authentication fields, and all non-QA rows.
import { pool } from '../src/db.js'

const oldName = 'qa_1797875003969_1e6678 Updated'
const newName = 'Compact power drill'
const description = 'Compact electric drill for furniture assembly and small home repairs. Pickup in Baner, Pune.'
const people = [
  [9, 'QA Owner Updated', 'Meera Patil'],
  [10, 'QA borrower', 'Rohan Kulkarni'],
  [11, 'QA both', 'Anika Shah'],
  [12, 'QA Browser Both', 'Devika Rao'],
]
const client = await pool.connect()
try {
  if (client.connection.stream.encrypted !== true || client.connection.stream.authorized !== true) throw new Error('Verified TLS is required')
  await client.query('BEGIN')
  const resource = await client.query(`SELECT r.id FROM acrep.resources r JOIN acrep.categories cat ON cat.id=r.category_id
    WHERE r.id=11 AND r.owner_id=9 AND cat.name='Power Tools' AND r.name=$1
      AND r.description='Isolated QA listing for PostgreSQL integration checks.' AND r.is_demo=FALSE FOR UPDATE OF r`, [oldName])
  if (resource.rowCount !== 1) throw new Error('QA resource precondition failed')
  for (const [id, oldFullName] of people) {
    const user = await client.query(`SELECT id FROM acrep.users WHERE id=$1 AND full_name=$2
      AND email LIKE 'qa\\_%@acrep.test' ESCAPE '\\' AND is_demo=FALSE FOR UPDATE`, [id, oldFullName])
    if (user.rowCount !== 1) throw new Error(`QA user ${id} precondition failed`)
  }
  const review = await client.query(`SELECT id FROM acrep.reviews WHERE id=13 AND resource_id=11 AND reviewer_id=10 AND comment='QA review'`)
  const report = await client.query(`SELECT id FROM acrep.reports WHERE id=1 AND resource_id=11 AND reporter_id=10 AND details='QA report' FOR UPDATE`)
  const notices = await client.query(`SELECT id FROM acrep.notifications WHERE id BETWEEN 3 AND 15 AND user_id IN (9,10) AND position($1 in message)>0 FOR UPDATE`, [oldName])
  if (review.rowCount !== 1 || report.rowCount !== 1 || notices.rowCount !== 13) throw new Error('QA related-content precondition failed')

  const changed = { users: [], resource: null, report: null, notifications: [] }
  for (const [id, oldFullName, newFullName] of people) {
    const result = await client.query(`UPDATE acrep.users SET full_name=$1 WHERE id=$2 AND full_name=$3 RETURNING id`, [newFullName, id, oldFullName])
    if (result.rowCount !== 1) throw new Error(`QA user ${id} update failed`)
    changed.users.push(id)
  }
  const updatedResource = await client.query(`UPDATE acrep.resources SET name=$1, description=$2, is_demo=TRUE
    WHERE id=11 AND name=$3 RETURNING id`, [newName, description, oldName])
  if (updatedResource.rowCount !== 1) throw new Error('QA resource update failed')
  changed.resource = updatedResource.rows[0].id
  const updatedReport = await client.query(`UPDATE acrep.reports SET details=$1 WHERE id=1 AND resource_id=11 AND details='QA report' RETURNING id`,
    ['The pickup instructions needed clarification.'])
  if (updatedReport.rowCount !== 1) throw new Error('QA report update failed')
  changed.report = updatedReport.rows[0].id
  const updatedNotices = await client.query(`UPDATE acrep.notifications
    SET message=replace(replace(message,$1,$2),'QA borrower','Rohan Kulkarni')
    WHERE id BETWEEN 3 AND 15 AND user_id IN (9,10) AND position($1 in message)>0 RETURNING id`, [oldName, newName])
  if (updatedNotices.rowCount !== 13) throw new Error('QA notification update failed')
  changed.notifications = updatedNotices.rows.map((row) => row.id).sort((a, b) => a - b)
  await client.query('COMMIT')
  console.log(JSON.stringify({ committed: true, changed }))
} catch (error) {
  await client.query('ROLLBACK')
  console.error(JSON.stringify({ committed: false, code: error.code || error.name, message: error.message }))
  process.exitCode = 1
} finally {
  client.release()
  await pool.end()
}
