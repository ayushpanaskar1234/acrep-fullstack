// Explicitly opted-in QA against the configured development database.
// Creates uniquely tagged users, exercises only their records, and removes its listing.
import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { pool } from '../src/db.js'

if (process.env.ACREP_DEV_E2E !== '1' || process.env.NODE_ENV === 'production') {
  throw new Error('Set ACREP_DEV_E2E=1 only after approving tagged development test records')
}
const base = 'http://localhost:5000/api'
const tag = `phase5e2e_${Date.now()}_${randomBytes(3).toString('hex')}`
const password = randomBytes(24).toString('base64url')
const ids = { users: [], bookings: [], payments: [], reviews: [], resource: null }
const tokens = {}
const results = []
const at = (h) => new Date(Date.now() + h * 3600000).toISOString()
async function api(method, path, body, token) {
  const response = await fetch(base + path, { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: response.status, data: await response.json().catch(() => null), headers: response.headers }
}
function expectStatus(value, status, label) { assert.equal(value.status, status, `${label}: HTTP ${value.status}`); return value.data }
async function check(name, fn) {
  try { const evidence = await fn(); results.push({ name, status: 'PASS', evidence }) }
  catch (error) { results.push({ name, status: 'FAIL', detail: String(error.message).slice(0, 180) }) }
}
async function register(kind, account_type) {
  const email = `${tag}_${kind}@acrep.test`
  const data = expectStatus(await api('POST', '/auth/register', { full_name: `Phase 5 Test ${kind}`, email, password, account_type, role: 'admin' }), 201, `register ${kind}`)
  assert.equal(data.user.role, 'user')
  ids.users.push(data.user.id)
  tokens[kind] = data.token
  return { email, id: data.user.id }
}

let owner, borrower
try {
  await check('health, readiness, categories, headers', async () => {
    const health = await api('GET', '/health'); expectStatus(health, 200, 'health'); assert.equal(health.data.ok, true)
    const ready = await api('GET', '/ready'); expectStatus(ready, 200, 'ready'); assert.equal(ready.data.ok, true)
    const categories = expectStatus(await api('GET', '/categories'), 200, 'categories').items
    assert.equal(categories.length, 7)
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
    return { categories: categories.length, nosniff: true }
  })
  await check('registration, login, validation, JWT and roles', async () => {
    owner = await register('owner', 'Owner'); borrower = await register('borrower', 'Borrower')
    expectStatus(await api('POST', '/auth/login', { email: owner.email, password }), 200, 'login')
    expectStatus(await api('POST', '/auth/login', { email: owner.email, password: 'invalid' }), 401, 'bad login')
    expectStatus(await api('POST', '/auth/register', { full_name: 'x', email: 'bad', password: 'short', account_type: 'Owner' }), 400, 'bad registration')
    expectStatus(await api('POST', '/auth/register', { full_name: 'Duplicate', email: owner.email, password, account_type: 'Owner' }), 409, 'duplicate registration')
    expectStatus(await api('GET', '/auth/me'), 401, 'missing JWT')
    expectStatus(await api('GET', '/auth/me', undefined, 'invalid.jwt'), 401, 'invalid JWT')
    expectStatus(await api('GET', '/admin/summary', undefined, tokens.owner), 403, 'nonadmin')
    expectStatus(await api('POST', '/resources', {}, tokens.borrower), 403, 'borrower resource')
    return { users: ids.users, roleSpoofing: 'rejected', adminAccess: 'denied' }
  })
  if (!owner || !borrower) throw new Error('Registration failed; dependent write tests cannot proceed')
  const category = expectStatus(await api('GET', '/categories'), 200, 'categories').items.find((x) => x.name === 'Power Tools').id
  const image_url = 'https://placehold.co/640x420/png?text=Cordless+Drill'
  const listing = { name: 'Community cordless drill (Phase 5 test)', category_id: category, description: `Tagged functional test listing ${tag}. Cordless drill and bit set available in Baner.`, price_per_hour: 37.5, address: 'Baner, Pune', latitude: 18.559, longitude: 73.7868, availability_status: 'Available', image_url }
  await check('resource create, edit, image and availability', async () => {
    const created = expectStatus(await api('POST', '/resources', listing, tokens.owner), 201, 'create resource')
    ids.resource = created.id
    let detail = expectStatus(await api('GET', `/resources/${ids.resource}`), 200, 'detail').item
    assert.equal(detail.image_url, image_url)
    assert.equal(detail.owner_id, owner.id)
    expectStatus(await api('PUT', `/resources/${ids.resource}`, { ...listing, name: 'Community cordless drill and bits (Phase 5 test)' }, tokens.borrower), 403, 'borrower edit')
    expectStatus(await api('PUT', `/resources/${ids.resource}`, { ...listing, name: 'Community cordless drill and bits (Phase 5 test)' }, tokens.owner), 200, 'owner edit')
    detail = expectStatus(await api('GET', `/resources/${ids.resource}`), 200, 'edited detail').item
    assert.match(detail.name, /and bits/)
    expectStatus(await api('PUT', `/resources/${ids.resource}/availability`, { availability_status: 'Unavailable' }, tokens.owner), 200, 'unavailable')
    expectStatus(await api('PUT', `/resources/${ids.resource}/availability`, { availability_status: 'Available' }, tokens.owner), 200, 'available')
    assert.equal(expectStatus(await api('GET', '/resources/mine', undefined, tokens.owner), 200, 'mine').items.some((x) => x.id === ids.resource), true)
    return { id: ids.resource, imageUrlStored: true, ownerEdit: true }
  })
  if (!ids.resource) throw new Error('Resource creation failed; dependent write tests cannot proceed')
  await check('search, combined filters, sorting, radius and empty state', async () => {
    const filtered = expectStatus(await api('GET', `/resources?q=${tag}&category_id=${category}&availability=Available&min_price=30&max_price=40&location=Baner&sort=price_asc`), 200, 'combined filters')
    assert.equal(filtered.total, 1); assert.equal(filtered.items[0].id, ids.resource)
    const empty = expectStatus(await api('GET', `/resources?q=${tag}&max_price=10`), 200, 'empty filter'); assert.equal(empty.total, 0)
    const sorted = expectStatus(await api('GET', '/resources?sort=price_asc'), 200, 'sort').items
    assert.ok(sorted.every((x, i) => i === 0 || sorted[i - 1].price_per_hour <= x.price_per_hour))
    const nearby = expectStatus(await api('GET', '/resources?lat=18.559&lng=73.7868&radius_km=0.2&sort=distance'), 200, 'radius').items
    assert.ok(nearby.some((x) => x.id === ids.resource))
    return { combinedTotal: filtered.total, emptyTotal: empty.total, radiusContainsTest: true }
  })
  await check('booking validation and overlap concurrency', async () => {
    expectStatus(await api('POST', '/bookings', { resource_id: ids.resource, start_at: at(30), end_at: at(29) }, tokens.borrower), 400, 'invalid dates')
    expectStatus(await api('POST', '/bookings', { resource_id: ids.resource, start_at: at(30), end_at: at(31) }, tokens.owner), 403, 'owner self booking')
    const slot = { resource_id: ids.resource, start_at: at(48), end_at: at(50) }
    const pair = await Promise.all([api('POST', '/bookings', slot, tokens.borrower), api('POST', '/bookings', slot, tokens.borrower)])
    assert.deepEqual(pair.map((x) => x.status).sort(), [201, 409])
    ids.bookings.push(pair.find((x) => x.status === 201).data.item.id)
    assert.equal(pair.find((x) => x.status === 201).data.item.total_amount, 75)
    const stored = await pool.query("SELECT COUNT(*) AS n FROM acrep.bookings WHERE resource_id=$1 AND status='Pending'", [ids.resource]); assert.equal(stored.rows[0].n, 1)
    return { booking: ids.bookings[0], amount: 75, concurrentStatuses: [201, 409] }
  })
  if (!ids.bookings.length) throw new Error('Booking creation failed; dependent write tests cannot proceed')
  await check('approval, payment, completion and review', async () => {
    const id = ids.bookings[0]
    expectStatus(await api('PUT', `/bookings/${id}/status`, { status: 'Approved' }, tokens.borrower), 403, 'borrower approval')
    expectStatus(await api('PUT', `/bookings/${id}/complete`, {}, tokens.owner), 409, 'premature completion')
    expectStatus(await api('PUT', `/bookings/${id}/status`, { status: 'Approved' }, tokens.owner), 200, 'owner approval')
    const ownerBookings = expectStatus(await api('GET', '/bookings/owner', undefined, tokens.owner), 200, 'owner bookings').items
    const borrowerBookings = expectStatus(await api('GET', '/bookings/my', undefined, tokens.borrower), 200, 'borrower bookings').items
    assert.equal(ownerBookings.find((b) => b.id === id).status, 'Approved')
    assert.equal(borrowerBookings.find((b) => b.id === id).status, 'Approved')
    expectStatus(await api('POST', '/payments', { booking_id: id, method: 'UPI' }, tokens.owner), 403, 'owner payment')
    const payment = expectStatus(await api('POST', '/payments', { booking_id: id, method: 'UPI' }, tokens.borrower), 201, 'simulated payment').item
    ids.payments.push(payment.id)
    assert.equal(payment.status, 'Paid'); assert.equal(payment.amount, 75); assert.match(payment.reference, /^SIM-/)
    expectStatus(await api('POST', '/payments', { booking_id: id, method: 'UPI' }, tokens.borrower), 409, 'duplicate payment')
    expectStatus(await api('POST', '/reviews', { booking_id: id, rating: 5 }, tokens.borrower), 409, 'premature review')
    // Only the tagged booking is moved into the past to exercise the real completion rule.
    const moved = await pool.query("UPDATE acrep.bookings SET start_at=now()-INTERVAL '2 hours', end_at=now()-INTERVAL '1 hour' WHERE id=$1 AND resource_id=$2 AND borrower_id=$3 RETURNING id", [id, ids.resource, borrower.id]); assert.equal(moved.rowCount, 1)
    expectStatus(await api('PUT', `/bookings/${id}/complete`, {}, tokens.owner), 200, 'completion')
    expectStatus(await api('POST', '/reviews', { booking_id: id, rating: 5, comment: 'Functional test review on tagged listing' }, tokens.borrower), 201, 'review')
    expectStatus(await api('POST', '/reviews', { booking_id: id, rating: 5 }, tokens.borrower), 409, 'duplicate review')
    const reviews = expectStatus(await api('GET', `/reviews/resource/${ids.resource}`), 200, 'reviews'); ids.reviews.push(reviews.items[0].id)
    assert.equal(reviews.count, 1); assert.equal(reviews.average, 5)
    return { approvedBothAccounts: true, payment: payment.id, review: ids.reviews[0] }
  })
  await check('rejection and cancellation', async () => {
    const rejected = expectStatus(await api('POST', '/bookings', { resource_id: ids.resource, start_at: at(72), end_at: at(73) }, tokens.borrower), 201, 'rejection booking').item.id; ids.bookings.push(rejected)
    expectStatus(await api('PUT', `/bookings/${rejected}/status`, { status: 'Rejected' }, tokens.owner), 200, 'reject')
    const cancelled = expectStatus(await api('POST', '/bookings', { resource_id: ids.resource, start_at: at(80), end_at: at(81) }, tokens.borrower), 201, 'cancellation booking').item.id; ids.bookings.push(cancelled)
    expectStatus(await api('PUT', `/bookings/${cancelled}/cancel`, {}, tokens.borrower), 200, 'cancel')
    return { rejected, cancelled }
  })
  await check('notifications, dashboard, demand and recommendations', async () => {
    const notes = expectStatus(await api('GET', '/notifications/my', undefined, tokens.borrower), 200, 'notifications')
    assert.ok(notes.items.length >= 1)
    const unreadBefore = notes.unread
    expectStatus(await api('PUT', `/notifications/${notes.items[0].id}/read`, {}, tokens.borrower), 200, 'mark read')
    expectStatus(await api('PUT', '/notifications/read-all', {}, tokens.borrower), 200, 'read all')
    const after = expectStatus(await api('GET', '/notifications/unread-count', undefined, tokens.borrower), 200, 'unread count'); assert.equal(after.unread, 0)
    const dashboard = expectStatus(await api('GET', '/analytics/dashboard', undefined, tokens.owner), 200, 'dashboard')
    const count = await pool.query('SELECT COUNT(*) AS n FROM acrep.resources WHERE owner_id=$1', [owner.id]); assert.equal(dashboard.metrics.listed, count.rows[0].n)
    expectStatus(await api('GET', '/payments/my', undefined, tokens.borrower), 200, 'payment history')
    expectStatus(await api('GET', '/payments/received', undefined, tokens.owner), 200, 'received payments')
    const demand = expectStatus(await api('GET', '/analytics/demand', undefined, tokens.owner), 200, 'demand')
    assert.ok(Array.isArray(demand.byCategory))
    const rec = expectStatus(await api('GET', '/analytics/recommendations?q=drill', undefined, tokens.borrower), 200, 'recommendations')
    assert.ok(rec.engine.startsWith('local-scoring'))
    assert.ok(rec.items.every((x, i) => i === 0 || rec.items[i - 1].score >= x.score))
    return { notificationCount: notes.items.length, unreadBefore, unreadAfter: after.unread, dashboardListed: dashboard.metrics.listed, recommendationEngine: rec.engine }
  })
  await check('restricted role and database consistency', async () => {
    const perms = await pool.query("SELECT has_column_privilege(current_user,'acrep.users','role','UPDATE') AS role_update, has_table_privilege(current_user,'acrep.users','DELETE') AS user_delete")
    assert.equal(perms.rows[0].role_update, 0); assert.equal(perms.rows[0].user_delete, 0)
    const paymentRows = await pool.query('SELECT p.id, p.amount, b.total_amount FROM acrep.payments p JOIN acrep.bookings b ON b.id=p.booking_id WHERE b.resource_id=$1', [ids.resource]); assert.equal(paymentRows.rows.length, 1); assert.equal(paymentRows.rows[0].amount, paymentRows.rows[0].total_amount)
    const active = await pool.query("SELECT COUNT(*) AS n FROM acrep.bookings WHERE resource_id=$1 AND status IN ('Pending','Approved')", [ids.resource]); assert.equal(active.rows[0].n, 0)
    return { roleUpdate: false, userDelete: false, activeBookings: 0 }
  })
} catch (error) {
  results.push({ name: 'dependent workflow', status: 'BLOCKED', detail: String(error.message).slice(0, 180) })
} finally {
  if (ids.resource && tokens.owner) {
    try {
      const active = await pool.query("SELECT COUNT(*) AS n FROM acrep.bookings WHERE resource_id=$1 AND status IN ('Pending','Approved')", [ids.resource])
      if (active.rows[0].n === 0) {
        expectStatus(await api('DELETE', `/resources/${ids.resource}`, undefined, tokens.owner), 200, 'cleanup listing')
        results.push({ name: 'tagged listing cleanup', status: 'PASS', evidence: 'resource and cascading booking/payment/review rows removed' })
      } else results.push({ name: 'tagged listing cleanup', status: 'BLOCKED', detail: 'Active tagged booking remains; listing retained' })
    } catch (error) { results.push({ name: 'tagged listing cleanup', status: 'FAIL', detail: String(error.message).slice(0, 180) }) }
  }
  console.log(JSON.stringify({ tag, ids, results }))
  await pool.end()
  if (results.some((x) => x.status === 'FAIL' || x.status === 'BLOCKED')) process.exitCode = 1
}
