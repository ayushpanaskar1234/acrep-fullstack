import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { config } from './config.js'
import { pool } from './db.js'
import { errorHandler, HttpError } from './lib/http.js'
import auth from './routes/auth.js'
import categories from './routes/categories.js'
import resources from './routes/resources.js'
import bookings from './routes/bookings.js'
import payments from './routes/payments.js'
import reviews from './routes/reviews.js'
import notifications from './routes/notifications.js'
import favourites from './routes/favourites.js'
import reports from './routes/reports.js'
import analytics from './routes/analytics.js'
import admin from './routes/admin.js'
import intelligence from './routes/intelligence.js'
const app = express()
app.disable('x-powered-by')
if (config.trustProxyHops) app.set('trust proxy', config.trustProxyHops)
app.use(helmet())
app.use(cors({ origin: (origin, done) => done(null, !origin || config.corsOrigin.includes(origin)) }))
const limitResponse = { error: { message: 'Too many requests. Try again later.' } }
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false, message: limitResponse }))
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, message: limitResponse })
app.use('/api/auth/login', authLimit)
app.use('/api/auth/register', authLimit)
app.use(express.json({ limit: '100kb' }))
app.get('/api/health', (_q, r) => r.json({ ok: true }))
app.get('/api/ready', async (_q, res) => {
  try { await pool.query('SELECT 1'); res.json({ ok: true }) }
  catch { res.status(503).json({ ok: false }) }
})
app.use('/api/auth', auth); app.use('/api/categories', categories); app.use('/api/resources', resources)
app.use('/api/bookings', bookings); app.use('/api/payments', payments); app.use('/api/reviews', reviews)
app.use('/api/notifications', notifications); app.use('/api/favourites', favourites); app.use('/api/reports', reports)
app.use('/api/analytics', analytics); app.use('/api/admin', admin)
app.use('/api/intelligence', intelligence)
app.use((_q, _r, next) => next(new HttpError(404, 'Not found')))
app.use(errorHandler)
app.listen(config.port, () => console.log(`ACREP API listening on :${config.port}`))
