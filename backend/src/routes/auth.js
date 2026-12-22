import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { pool } from '../db.js'
import { asyncHandler, HttpError, validate } from '../lib/http.js'
import { authenticate, signToken } from '../middleware/auth.js'
const r = Router()
const pub = (u) => ({ id: u.id, full_name: u.full_name, email: u.email, phone: u.phone, address: u.address, city: u.city, pincode: u.pincode, account_type: u.account_type, role: u.role, created_at: u.created_at })
const profile = {
  full_name: { required: true, min: 2, max: 100 },
  phone: { pattern: /^\d{10}$/, message: 'Enter a 10-digit phone number' },
  address: { max: 255 }, city: { max: 80 },
  pincode: { pattern: /^\d{6}$/, message: 'Enter a 6-digit pincode' },
  account_type: { required: true, enum: ['Owner', 'Borrower', 'Both'] },
}
r.post('/register', asyncHandler(async (req, res) => {
  const d = validate(req.body, { ...profile, email: { required: true, max: 150, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email' }, password: { required: true, min: 8, max: 72 } })
  if (Buffer.byteLength(d.password, 'utf8') > 72) throw new HttpError(400, 'Validation failed', { password: 'Password must be at most 72 UTF-8 bytes' })
  const email = d.email.toLowerCase()
  const { rows: dup } = await pool.query('SELECT id FROM users WHERE email = $1', [email])
  if (dup.length) throw new HttpError(409, 'Email already registered', { email: 'Email already registered' })
  const hash = await bcrypt.hash(d.password, 10)
  // `role` is never taken from the request: new accounts are always 'user'.
  let rows
  try {
    ({ rows } = await pool.query('INSERT INTO users (full_name,email,phone,password_hash,address,city,pincode,account_type) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
      [d.full_name, email, d.phone || null, hash, d.address || null, d.city || null, d.pincode || null, d.account_type]))
  } catch (e) {
    if (e.code === '23505') throw new HttpError(409, 'Email already registered', { email: 'Email already registered' })
    throw e
  }
  res.status(201).json({ token: signToken(rows[0]), user: pub(rows[0]) })
}))
r.post('/login', asyncHandler(async (req, res) => {
  const d = validate(req.body, { email: { required: true }, password: { required: true } })
  const { rows: rows } = await pool.query('SELECT * FROM users WHERE email = $1', [d.email.toLowerCase()])
  const u = rows[0]
  if (!u || !(await bcrypt.compare(d.password, u.password_hash))) throw new HttpError(401, 'Invalid email or password')
  if (!u.is_active) throw new HttpError(403, 'This account has been disabled')
  res.json({ token: signToken(u), user: pub(u) })
}))
r.get('/me', authenticate, asyncHandler(async (req, res) => {
  const { rows: rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.user.id]); res.json({ user: pub(rows[0]) })
}))
r.put('/me', authenticate, asyncHandler(async (req, res) => {
  const d = validate(req.body, profile)
  await pool.query('UPDATE users SET full_name=$1, phone=$2, address=$3, city=$4, pincode=$5, account_type=$6 WHERE id=$7',
    [d.full_name, d.phone || null, d.address || null, d.city || null, d.pincode || null, d.account_type, req.user.id])
  const { rows: rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.user.id]); res.json({ user: pub(rows[0]) })
}))
export default r
