import { Router } from 'express'
import { pool } from '../db.js'
import { asyncHandler } from '../lib/http.js'
import { authenticate } from '../middleware/auth.js'
import { RESOURCE_COLS as COLS, RESOURCE_FROM as FROM } from '../lib/sql.js'
import { distanceSql, validCoords } from '../services/geo.js'
import { baselineForecast, demandInsights } from '../services/forecast.js'
import { scoreResource } from '../services/recommend.js'
import { interpretSearch, aiEnabled } from '../services/ai.js'
const r = Router()
r.use(authenticate)
const num = (v) => (v === undefined || v === '' ? NaN : Number(v))

r.get('/dashboard', asyncHandler(async (req, res) => {
  const uid = req.user.id
  const { rows: [own] } = await pool.query(`SELECT COUNT(*) AS listed, COUNT(*) FILTER (WHERE availability_status = 'Available' AND is_suspended = FALSE) AS available FROM resources WHERE owner_id = $1`, [uid])
  const { rows: [act] } = await pool.query(`SELECT COUNT(*) AS n FROM bookings b JOIN resources r ON r.id = b.resource_id WHERE b.status = 'Approved' AND b.end_at > now() AND (b.borrower_id = $1 OR r.owner_id = $2)`, [uid, uid])
  const { rows: [pend] } = await pool.query(`SELECT COUNT(*) AS n FROM bookings b JOIN resources r ON r.id = b.resource_id WHERE b.status = 'Pending' AND r.owner_id = $1`, [uid])
  const { rows: byCategory } = await pool.query(`SELECT c.name, COUNT(r.id) AS count FROM categories c LEFT JOIN resources r ON r.category_id = c.id AND r.is_suspended = FALSE GROUP BY c.id, c.name ORDER BY c.id`)
  const { rows: activity } = await pool.query(`SELECT to_char(b.start_at AT TIME ZONE 'UTC', 'YYYY-MM') AS ym, COUNT(*) AS count FROM bookings b JOIN resources r ON r.id = b.resource_id
    WHERE (b.borrower_id = $1 OR r.owner_id = $2) AND b.start_at >= now() - INTERVAL '6 months' GROUP BY ym ORDER BY ym`, [uid, uid])
  const { rows: recent } = await pool.query('SELECT id, type, message, link, is_read, created_at FROM notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 5', [uid])
  const { rows: latest } = await pool.query(`SELECT ${COLS}, NULL AS distance_km ${FROM} WHERE r.is_suspended = FALSE ORDER BY r.created_at DESC LIMIT 30`)
  res.json({ metrics: { listed: own.listed, available: own.available, activeBookings: act.n, pendingRequests: pend.n }, byCategory, activity, recent, latest })
}))

r.get('/recommendations', asyncHandler(async (req, res) => {
  const q = req.query, uid = req.user.id
  const { rows: cats } = await pool.query('SELECT id, name FROM categories')
  let categoryId = Number.isInteger(num(q.category_id)) ? num(q.category_id) : null
  let maxPrice = Number.isFinite(num(q.max_price)) ? num(q.max_price) : null
  let keywords = []
  let aiUsed = false
  let interpretationSource = 'none'
  if (q.q) {
    const interpretation = await interpretSearch(q.q, cats.map((c) => c.name))
    const parsed = interpretation.filters
    interpretationSource = interpretation.source
    aiUsed = interpretation.source === 'external-ai'
    if (!categoryId && parsed.category) categoryId = cats.find((c) => c.name === parsed.category)?.id ?? null
    if (maxPrice === null && parsed.max_price) maxPrice = parsed.max_price
    keywords = parsed.keywords
  }
  const lat = num(q.lat), lng = num(q.lng), hasLoc = validCoords(lat, lng)
  const start = q.start_at ? new Date(q.start_at) : null, end = q.end_at ? new Date(q.end_at) : null
  const window = start && end && !isNaN(start) && !isNaN(end) && end > start ? { start, end } : null
  const { rows: cands } = await pool.query(`SELECT ${COLS}, ${hasLoc ? distanceSql('$1', '$2') : 'NULL'} AS distance_km,
    (SELECT COUNT(*) FROM bookings cb WHERE cb.resource_id=r.id AND cb.status='Completed') AS completed_bookings ${FROM}
    WHERE r.is_suspended = FALSE AND r.owner_id <> ${hasLoc ? '$3' : '$1'} AND r.availability_status = 'Available' LIMIT 300`, [...(hasLoc ? [lat, lng] : []), uid])
  const { rows: past } = await pool.query('SELECT DISTINCT r.category_id FROM bookings b JOIN resources r ON r.id = b.resource_id WHERE b.borrower_id = $1', [uid])
  const { rows: favourites } = await pool.query('SELECT f.resource_id, r.category_id FROM favourites f JOIN resources r ON r.id=f.resource_id WHERE f.user_id=$1', [uid])
  const { rows: [profile] } = await pool.query('SELECT city FROM users WHERE id=$1', [uid])
  const { rows: historyPrices } = await pool.query(`SELECT r.price_per_hour FROM bookings b JOIN resources r ON r.id=b.resource_id
    WHERE b.borrower_id=$1 AND b.status IN ('Approved','Completed') ORDER BY b.created_at DESC LIMIT 20`, [uid])
  const inferredBudget = historyPrices.length ? Math.round(historyPrices.reduce((sum, row) => sum + Number(row.price_per_hour), 0) / historyPrices.length * 1.25) : null
  const budgetSource = maxPrice != null ? 'requested' : inferredBudget != null ? 'booking-history' : 'none'
  if (maxPrice == null) maxPrice = inferredBudget
  let busy = new Set()
  if (window) { const { rows: rows } = await pool.query(`SELECT DISTINCT resource_id FROM bookings WHERE status IN ('Pending','Approved') AND start_at < $1 AND end_at > $2`, [window.end, window.start]); busy = new Set(rows.map((x) => x.resource_id)) }
  const ctx = { categoryId, maxPrice, budgetSource, keywords, window, radiusKm: Number.isFinite(num(q.radius_km)) ? num(q.radius_km) : 15,
    pastCategories: new Set(past.map((p) => p.category_id)), favouriteIds: new Set(favourites.map((f) => f.resource_id)),
    favouriteCategories: new Set(favourites.map((f) => f.category_id)), city: profile?.city?.trim() || null }
  const items = cands.map((c) => ({ ...c, conflicts: busy.has(c.id) })).map((c) => ({ resource: c, ...scoreResource(c, ctx) }))
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 12)
  res.json({ engine: aiUsed ? 'local-scoring + LLM query parsing' : 'local-scoring', ai_configured: aiEnabled(), ai_used: aiUsed,
    interpretation_source: interpretationSource, has_location: hasLoc, has_history: past.length > 0, budget_source: budgetSource, items })
}))

r.get('/demand', asyncHandler(async (req, res) => {
  const ACTIVE = `('Pending','Approved','Completed')`
  const { rows: byCategory } = await pool.query(`SELECT c.name, COUNT(b.id) AS bookings FROM categories c LEFT JOIN resources r ON r.category_id = c.id LEFT JOIN bookings b ON b.resource_id = r.id AND b.status IN ${ACTIVE} GROUP BY c.id, c.name ORDER BY bookings DESC`)
  const { rows: byMonth } = await pool.query(`SELECT to_char(start_at AT TIME ZONE 'UTC', 'YYYY-MM') AS ym, COUNT(*) AS bookings FROM bookings WHERE status IN ${ACTIVE} AND start_at >= now() - INTERVAL '12 months' GROUP BY ym ORDER BY ym`)
  const { rows: byWeekday } = await pool.query(`SELECT (EXTRACT(DOW FROM start_at AT TIME ZONE 'UTC')::int + 1) AS dow, COUNT(*) AS bookings FROM bookings WHERE status IN ${ACTIVE} GROUP BY dow ORDER BY dow`)
  const { rows: byHour } = await pool.query(`SELECT EXTRACT(HOUR FROM start_at AT TIME ZONE 'UTC')::int AS hr, COUNT(*) AS bookings FROM bookings WHERE status IN ${ACTIVE} GROUP BY hr ORDER BY hr`)
  const { rows: utilization } = await pool.query(`SELECT r.id, r.name, COUNT(b.id) AS bookings, COALESCE(SUM(b.duration_hours), 0) AS booked_hours FROM resources r
    LEFT JOIN bookings b ON b.resource_id = r.id AND b.status IN ('Approved','Completed') AND b.start_at >= now() - INTERVAL '30 days' AND b.start_at < now()
    WHERE r.owner_id = $1 GROUP BY r.id, r.name ORDER BY booked_hours DESC`, [req.user.id])
  const { rows: dates } = await pool.query(`SELECT start_at FROM bookings WHERE status IN ('Approved','Completed')`)
  const { rows: [demo] } = await pool.query('SELECT COUNT(*) AS n FROM bookings b JOIN resources r ON r.id = b.resource_id WHERE r.is_demo = TRUE')
  res.json({ byCategory, byMonth, byWeekday, byHour, utilization, insights: demandInsights(byCategory, byMonth, byHour),
    forecast: baselineForecast(dates.map((d) => d.start_at)), includesDemoData: demo.n > 0, timezoneNote: 'Weekday and hour are in UTC.' })
}))
export default r
