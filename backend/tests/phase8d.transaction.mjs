// Explicitly approved Phase 8D live transaction. Creates only tagged records.
// Run once from backend with ACREP_PHASE8D_APPROVED=1. Never prints secrets.
import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { pool } from '../src/db.js'

if (process.env.ACREP_PHASE8D_APPROVED !== '1') throw new Error('Explicit Phase 8D approval flag required')
const base = 'https://acrep-api-ayushpanaskar1234.onrender.com/api'
const tag = `phase8d_${Date.now()}_${randomBytes(3).toString('hex')}`
const password = randomBytes(24).toString('base64url')
const ids = { owner: null, borrower: null, resource: null, booking: null, payment: null, review: null }
const tokens = {}
const passed = []
const at = (ms) => new Date(Date.now() + ms).toISOString()

async function api(method, path, body, token) {
  const response = await fetch(base + path, { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(90000) })
  return { status: response.status, data: await response.json().catch(() => null) }
}
function ok(result, expected, label) { assert.equal(result.status, expected, `${label}: HTTP ${result.status}`); return result.data }

try {
  for (const [kind, type] of [['owner', 'Owner'], ['borrower', 'Borrower']]) {
    const email = `${tag}_${kind}@acrep.test`
    const register = ok(await api('POST', '/auth/register', { full_name: `Phase 8D ${kind} test`, email, password, account_type: type }), 201, `register ${kind}`)
    ids[kind] = register.user.id
    assert.equal(register.user.role, 'user')
    const login = ok(await api('POST', '/auth/login', { email, password }), 200, `login ${kind}`)
    tokens[kind] = login.token
  }
  passed.push('tagged registration and login')

  const categories = ok(await api('GET', '/categories'), 200, 'categories').items
  const category = categories.find((c) => c.name === 'Power Tools')
  assert.ok(category)
  const listing = { name: `${tag} Cordless drill`, category_id: category.id, description: `Tagged Phase 8D test listing ${tag}. Cordless drill for API transaction verification.`, price_per_hour: 40, address: 'Baner, Pune', latitude: 18.559, longitude: 73.7868, availability_status: 'Available' }
  ids.resource = ok(await api('POST', '/resources', listing, tokens.owner), 201, 'create resource').id
  ok(await api('PUT', `/resources/${ids.resource}`, { ...listing, name: `${tag} Cordless drill kit` }, tokens.owner), 200, 'edit resource')
  const detail = ok(await api('GET', `/resources/${ids.resource}`), 200, 'detail').item
  assert.equal(detail.owner_id, ids.owner)
  assert.equal(detail.name, `${tag} Cordless drill kit`)
  passed.push('tagged resource creation and editing')

  const start = at(75000)
  const end = new Date(new Date(start).getTime() + 60 * 60000).toISOString()
  const booking = ok(await api('POST', '/bookings', { resource_id: ids.resource, start_at: start, end_at: end }, tokens.borrower), 201, 'book').item
  ids.booking = booking.id
  assert.equal(booking.total_amount, 40)
  ok(await api('PUT', `/bookings/${ids.booking}/status`, { status: 'Approved' }, tokens.owner), 200, 'approve')
  passed.push('booking and owner approval')

  const payment = ok(await api('POST', '/payments', { booking_id: ids.booking, method: 'UPI' }, tokens.borrower), 201, 'simulated payment').item
  ids.payment = payment.id
  assert.equal(payment.status, 'Paid')
  assert.equal(payment.amount, 40)
  assert.match(payment.reference, /^SIM-/)
  assert.equal((await api('POST', '/payments', { booking_id: ids.booking, method: 'UPI' }, tokens.borrower)).status, 409)
  passed.push('simulated payment and duplicate prevention')

  const wait = new Date(start).getTime() - Date.now() + 1500
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
  ok(await api('PUT', `/bookings/${ids.booking}/complete`, {}, tokens.owner), 200, 'complete')
  ok(await api('POST', '/reviews', { booking_id: ids.booking, rating: 5, comment: `Tagged Phase 8D review ${tag}` }, tokens.borrower), 201, 'review')
  assert.equal((await api('POST', '/reviews', { booking_id: ids.booking, rating: 5 }, tokens.borrower)).status, 409)
  const reviews = ok(await api('GET', `/reviews/resource/${ids.resource}`), 200, 'reviews')
  assert.equal(reviews.count, 1)
  ids.review = reviews.items[0].id
  passed.push('completion, review and duplicate prevention')

  const { rows: [verify] } = await pool.query(`SELECT r.owner_id, b.borrower_id, b.status, p.payer_id, p.amount, p.is_simulated, v.reviewer_id
    FROM acrep.resources r JOIN acrep.bookings b ON b.resource_id=r.id
    JOIN acrep.payments p ON p.booking_id=b.id JOIN acrep.reviews v ON v.booking_id=b.id
    WHERE r.id=$1 AND b.id=$2 AND p.id=$3 AND v.id=$4`, [ids.resource, ids.booking, ids.payment, ids.review])
  assert.equal(verify.owner_id, ids.owner)
  assert.equal(verify.borrower_id, ids.borrower)
  assert.equal(verify.payer_id, ids.borrower)
  assert.equal(verify.reviewer_id, ids.borrower)
  assert.equal(verify.status, 'Completed')
  assert.equal(verify.amount, 40)
  assert.equal(verify.is_simulated, 1)
  passed.push('exact-ID database relationship verification')
} catch (error) {
  console.log(JSON.stringify({ status: 'FAIL', tag, ids, passed, error: String(error.message).slice(0, 180) }))
  process.exitCode = 1
} finally {
  if (ids.resource && ids.owner && tokens.owner) {
    try {
      const { rows: [guard] } = await pool.query('SELECT id, owner_id, name FROM acrep.resources WHERE id=$1', [ids.resource])
      if (guard?.owner_id === ids.owner && guard.name.startsWith(tag)) {
        ok(await api('DELETE', `/resources/${ids.resource}`, undefined, tokens.owner), 200, 'delete tagged listing')
        const { rows: [counts] } = await pool.query(`SELECT
          (SELECT COUNT(*) FROM acrep.resources WHERE id=$1) AS resources,
          (SELECT COUNT(*) FROM acrep.bookings WHERE id=$2) AS bookings,
          (SELECT COUNT(*) FROM acrep.payments WHERE id=$3) AS payments,
          (SELECT COUNT(*) FROM acrep.reviews WHERE id=$4) AS reviews,
          (SELECT COUNT(*) FROM acrep.notifications WHERE user_id IN ($5,$6)) AS notifications`, [ids.resource, ids.booking || -1, ids.payment || -1, ids.review || -1, ids.owner, ids.borrower])
        assert.equal(counts.resources + counts.bookings + counts.payments + counts.reviews, 0)
        console.log(JSON.stringify({ status: 'CLEANED_LISTING', tag, ids, passed, remainingTaggedUsers: 2, remainingPrivateNotifications: counts.notifications }))
      } else throw new Error('Tagged resource guard failed; no deletion attempted')
    } catch (error) {
      console.log(JSON.stringify({ status: 'CLEANUP_BLOCKED', tag, ids, reason: String(error.message).slice(0, 180) }))
      process.exitCode = 1
    }
  }
  await pool.end()
}
