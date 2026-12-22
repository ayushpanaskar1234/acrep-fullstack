import { Router } from 'express'
import { pool, tx } from '../db.js'
import { asyncHandler, HttpError } from '../lib/http.js'
import { authenticate } from '../middleware/auth.js'
import { notify } from '../services/notify.js'
const r = Router()
// Reminders are generated lazily (on poll/list) for approved bookings starting within 24h; reminder_sent prevents duplicates.
async function reminders(uid) {
  const { rows: rows } = await pool.query(`SELECT b.id, rs.name FROM bookings b JOIN resources rs ON rs.id = b.resource_id
    WHERE b.borrower_id = $1 AND b.status = 'Approved' AND b.reminder_sent = FALSE AND b.start_at > now() AND b.start_at <= now() + INTERVAL '24 hours'`, [uid])
  for (const b of rows) {
    await tx(async (c) => {
      const u = await c.query('UPDATE bookings SET reminder_sent = TRUE WHERE id = $1 AND reminder_sent = FALSE', [b.id])
      if (u.rowCount) await notify(c, uid, 'Reminder', `Upcoming booking: ${b.name} starts within 24 hours`, '/bookings')
    })
  }
}
const unread = async (uid) => (await pool.query('SELECT COUNT(*) AS n FROM notifications WHERE user_id = $1 AND is_read = FALSE', [uid])).rows[0].n
r.get('/my', authenticate, asyncHandler(async (req, res) => {
  await reminders(req.user.id)
  const { rows: items } = await pool.query('SELECT id, type, message, link, is_read, created_at FROM notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 50', [req.user.id])
  res.json({ items, unread: await unread(req.user.id) })
}))
r.get('/unread-count', authenticate, asyncHandler(async (req, res) => { await reminders(req.user.id); res.json({ unread: await unread(req.user.id) }) }))
r.put('/read-all', authenticate, asyncHandler(async (req, res) => { await pool.query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [req.user.id]); res.json({ ok: true }) }))
r.put('/:id/read', authenticate, asyncHandler(async (req, res) => {
  const u = await pool.query('UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2', [Number(req.params.id), req.user.id])
  if (!u.rowCount) throw new HttpError(404, 'Notification not found'); res.json({ ok: true })
}))
export default r
