import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { pool } from '../db.js'
import { asyncHandler, HttpError, validate } from '../lib/http.js'
import { authenticate, requireAccount } from '../middleware/auth.js'
import { generateDescription, interpretSearch } from '../services/ai.js'
import { suggestPrice } from '../services/pricing.js'

const r = Router()
r.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: { message: 'Too many intelligent assistant requests. Try again later.' } } }))

const categories = async () => (await pool.query('SELECT id, name FROM categories ORDER BY id')).rows
r.post('/search/interpret', asyncHandler(async (req, res) => {
  const { text } = validate(req.body, { text: { required: true, min: 3, max: 300 } })
  const cats = await categories()
  res.json(await interpretSearch(text, cats.map((c) => c.name)))
}))

r.post('/pricing', authenticate, requireAccount('Owner', 'Both'), asyncHandler(async (req, res) => {
  const d = validate(req.body, { category_id: { type: 'number', required: true, int: true, min: 1 }, address: { max: 255 }, resource_id: { type: 'number', int: true, min: 1 } })
  const cats = await categories()
  if (!cats.some((c) => c.id === d.category_id)) throw new HttpError(400, 'Unknown category')
  const { rows } = await pool.query(`SELECT r.price_per_hour, r.address, r.is_demo,
    (SELECT COUNT(*) FROM bookings b WHERE b.resource_id=r.id AND b.status IN ('Approved','Completed') AND b.created_at >= now()-INTERVAL '90 days') AS recent_bookings
    FROM resources r WHERE r.category_id=$1 AND r.is_suspended=FALSE AND r.id <> $2 ORDER BY r.created_at DESC LIMIT 100`, [d.category_id, d.resource_id ?? 0])
  res.json({ source: 'local-comparables', suggestion: suggestPrice(rows, d.address) })
}))

r.post('/description', authenticate, requireAccount('Owner', 'Both'), asyncHandler(async (req, res) => {
  const d = validate(req.body, { name: { required: true, min: 3, max: 120 }, category_id: { type: 'number', required: true, int: true, min: 1 }, address: { required: true, min: 5, max: 255 } })
  const cats = await categories()
  const category = cats.find((c) => c.id === d.category_id)?.name
  if (!category) throw new HttpError(400, 'Unknown category')
  const out = await generateDescription({ name: d.name, category, address: d.address })
  res.json({ ...out, editable: true })
}))
export default r
