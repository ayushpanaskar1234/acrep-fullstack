// Opt-in live suite. Never point this at production.
import 'dotenv/config'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import pg from 'pg'
if (process.env.ACREP_LIVE_INTEGRATION !== '1' || process.env.NODE_ENV === 'production') throw new Error('Set ACREP_LIVE_INTEGRATION=1 for a development database')
if (!process.env.ACREP_TEST_DATABASE_URL) throw new Error('Configure an isolated test database before running live integration tests')
if (!process.env.ACREP_TEST_OWNER_DATABASE_URL) throw new Error('Configure an owner connection for the isolated test project')
const projectRef = (value) => { const url = new URL(value); return url.hostname.endsWith('.pooler.supabase.com') ? decodeURIComponent(url.username).split('.').at(-1) : url.hostname.match(/^db\.([^.]+)\.supabase\.co$/)?.[1] }
if (!projectRef(process.env.ACREP_TEST_DATABASE_URL) || projectRef(process.env.ACREP_TEST_DATABASE_URL) === projectRef(process.env.DATABASE_URL)) throw new Error('Live integration tests require a distinct Supabase project')
if (projectRef(process.env.ACREP_TEST_OWNER_DATABASE_URL) !== projectRef(process.env.ACREP_TEST_DATABASE_URL)) throw new Error('Test owner connection must use the isolated test project')
process.env.DATABASE_URL = process.env.ACREP_TEST_DATABASE_URL
const { pool } = await import('../src/db.js')
const ownerUrl = new URL(process.env.ACREP_TEST_OWNER_DATABASE_URL)
if (!['postgres:', 'postgresql:'].includes(ownerUrl.protocol) || ownerUrl.searchParams.get('sslmode') === 'disable' || ['sslcert', 'sslkey', 'sslrootcert'].some((key) => ownerUrl.searchParams.has(key))) throw new Error('Test owner URL must use PostgreSQL TLS configured by the test harness')
ownerUrl.searchParams.delete('sslmode')
ownerUrl.searchParams.delete('options')
const ownerPool = new pg.Pool({ connectionString: ownerUrl.toString(), max: 1, ssl: pool.options.ssl,
  options: '-c search_path=acrep,pg_catalog,pg_temp -c TimeZone=UTC' })
const listener = createServer()
const port = await new Promise((resolve, reject) => { listener.once('error', reject); listener.listen(0, '127.0.0.1', () => { const value = listener.address().port; listener.close(() => resolve(value)) }) })
const server = spawn(process.execPath, ['src/index.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: String(port), NODE_ENV: 'test' }, stdio: ['ignore', 'pipe', 'pipe'] })
await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error('Test API startup timed out')), 10000); server.once('exit', () => { clearTimeout(timer); reject(new Error('Test API exited during startup')) }); server.stdout.on('data', (data) => { if (data.toString().includes('ACREP API listening')) { clearTimeout(timer); resolve() } }) })
const base = `http://127.0.0.1:${port}/api`
const tag = `qa_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
const password = crypto.randomBytes(24).toString('base64url')
const users = [], tokens = {}, ids = {}, results = []
const at = (h) => new Date(Date.now() + h * 3600000).toISOString()
async function api(method, path, body, token) {
  const r = await fetch(base + path, { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: r.status, data: await r.json().catch(() => null) }
}
const ok = (r, code) => assert.equal(r.status, code)
async function check(name, fn) {
  try { await fn(); results.push({ name, result: 'PASS' }) }
  catch (e) { results.push({ name, result: 'FAIL', reason: e.name === 'AssertionError' ? e.message.slice(0, 100) : e.code || e.name }) }
}
async function register(kind, account_type) {
  const email = `${tag}_${kind}@acrep.test`
  const r = await api('POST', '/auth/register', { full_name: `QA ${kind}`, email, password, account_type, role: 'admin' }); ok(r, 201)
  assert.equal(r.data.user.role, 'user'); assert.equal(r.data.user.password_hash, undefined)
  users.push({ id: r.data.user.id, email }); ids[kind] = r.data.user.id; tokens[kind] = r.data.token
}
try {
  await check('health and categories', async () => { ok(await api('GET', '/health'), 200); ok(await api('GET', '/ready'), 200); const r = await api('GET', '/categories'); ok(r, 200); assert.equal(r.data.items.length, 7); ids.category = r.data.items.find((x) => x.name === 'Power Tools').id })
  await check('registration and role spoofing', async () => { await register('owner', 'Owner'); await register('borrower', 'Borrower'); await register('both', 'Both') })
  if (!tokens.owner || !tokens.borrower || !tokens.both) throw new Error('Registration blocked dependent tests')
  await check('duplicate registration, login, JWT and profile', async () => {
    ok(await api('POST', '/auth/register', { full_name: 'QA Dup', email: users[0].email, password, account_type: 'Owner' }), 409)
    ok(await api('POST', '/auth/login', { email: users[0].email, password: 'wrong-password' }), 401)
    ok(await api('POST', '/auth/login', { email: users[0].email, password }), 200)
    ok(await api('GET', '/auth/me'), 401); ok(await api('GET', '/auth/me', undefined, 'invalid.jwt'), 401)
    ok(await api('GET', '/auth/me', undefined, tokens.owner), 200)
    ok(await api('PUT', '/auth/me', { full_name: 'QA Owner Updated', account_type: 'Owner' }, tokens.owner), 200)
    ok(await api('GET', '/admin/summary', undefined, tokens.owner), 403)
  })
  const body = { name: `${tag} Drill`, category_id: ids.category, description: 'Isolated QA listing for PostgreSQL integration checks.', price_per_hour: 37.5, address: 'Baner, Pune', latitude: 18.559, longitude: 73.7868, availability_status: 'Available' }
  await check('resource CRUD, ownership and API types', async () => {
    ok(await api('POST', '/resources', body, tokens.borrower), 403)
    const r = await api('POST', '/resources', body, tokens.owner); ok(r, 201); ids.resource = r.data.id
    const d = await api('GET', `/resources/${ids.resource}`); ok(d, 200)
    for (const key of ['id', 'price_per_hour', 'latitude', 'is_demo', 'avg_rating']) assert.equal(typeof d.data.item[key], 'number', key)
    ok(await api('PUT', `/resources/${ids.resource}`, { ...body, name: `${tag} Updated` }, tokens.borrower), 403)
    ok(await api('PUT', `/resources/${ids.resource}`, { ...body, name: `${tag} Updated` }, tokens.owner), 200)
    const mine = await api('GET', '/resources/mine', undefined, tokens.owner); ok(mine, 200); assert.ok(mine.data.items.some((x) => x.id === ids.resource))
  })
  if (!ids.resource) throw new Error('Resource blocked dependent tests')
  await check('search, filters, pagination, sorting and radius', async () => {
    const r = await api('GET', `/resources?q=${encodeURIComponent(tag)}&category_id=${ids.category}&min_price=30&max_price=40&availability=Available&location=baner&page_size=1`); ok(r, 200); assert.equal(r.data.total, 1)
    const sort = await api('GET', '/resources?sort=price_asc&page_size=2'); ok(sort, 200); assert.ok(sort.data.items[0].price_per_hour <= sort.data.items[1].price_per_hour)
    const near = await api('GET', '/resources?lat=18.559&lng=73.7868&radius_km=0.1&sort=distance'); ok(near, 200); assert.ok(near.data.items.some((x) => x.id === ids.resource))
    ok(await api('GET', `/resources/${ids.resource}/similar`), 200); ok(await api('GET', `/resources/${ids.resource}/availability`), 200)
  })
  await check('booking validation and concurrent overlap', async () => {
    ok(await api('POST', '/bookings', { resource_id: ids.resource, start_at: at(30), end_at: at(29) }, tokens.borrower), 400)
    ok(await api('POST', '/bookings', { resource_id: ids.resource, start_at: at(30), end_at: at(31) }, tokens.owner), 403)
    const slot = { resource_id: ids.resource, start_at: at(48), end_at: at(50) }
    const pair = await Promise.all([api('POST', '/bookings', slot, tokens.borrower), api('POST', '/bookings', slot, tokens.both)])
    assert.deepEqual(pair.map((x) => x.status).sort(), [201, 409]); ids.booking = pair.find((x) => x.status === 201).data.item.id
    const q = await pool.query(`SELECT COUNT(*) AS n FROM bookings WHERE resource_id=$1 AND status='Pending' AND start_at=$2`, [ids.resource, slot.start_at]); assert.equal(q.rows[0].n, 1)
  })
  if (!ids.booking) throw new Error('Booking blocked dependent tests')
  await check('approval and simulated payment', async () => {
    ok(await api('PUT', `/bookings/${ids.booking}/status`, { status: 'Approved' }, tokens.borrower), 403)
    ok(await api('PUT', `/bookings/${ids.booking}/complete`, {}, tokens.owner), 409)
    ok(await api('PUT', `/bookings/${ids.booking}/status`, { status: 'Approved' }, tokens.owner), 200)
    const b = await api('GET', `/bookings/${ids.booking}`, undefined, tokens.owner); ok(b, 200); ids.payer = b.data.item.borrower_id === ids.borrower ? 'borrower' : 'both'
    ok(await api('POST', '/payments', { booking_id: ids.booking, method: 'UPI' }, tokens.owner), 403)
    const paid = await api('POST', '/payments', { booking_id: ids.booking, method: 'UPI' }, tokens[ids.payer]); ok(paid, 201); assert.equal(paid.data.item.status, 'Paid'); assert.match(paid.data.item.reference, /^SIM-/)
    ok(await api('POST', '/payments', { booking_id: ids.booking, method: 'UPI' }, tokens[ids.payer]), 409)
  })
  await check('completion and reviews', async () => {
    ok(await api('POST', '/reviews', { booking_id: ids.booking, rating: 5 }, tokens[ids.payer]), 409)
    await pool.query(`UPDATE bookings SET start_at=now()-INTERVAL '2 hours', end_at=now()-INTERVAL '1 hour' WHERE id=$1 AND resource_id=$2`, [ids.booking, ids.resource])
    ok(await api('PUT', `/bookings/${ids.booking}/complete`, {}, tokens.owner), 200)
    ok(await api('POST', '/reviews', { booking_id: ids.booking, rating: 5, comment: 'QA review' }, tokens[ids.payer]), 201)
    ok(await api('POST', '/reviews', { booking_id: ids.booking, rating: 5 }, tokens[ids.payer]), 409)
    const r = await api('GET', `/reviews/resource/${ids.resource}`); ok(r, 200); assert.equal(r.data.count, 1)
  })
  await check('rejection, cancellation and pending payment gate', async () => {
    const pending = await api('POST', '/bookings', { resource_id: ids.resource, start_at: at(72), end_at: at(73) }, tokens.borrower); ok(pending, 201)
    ok(await api('POST', '/payments', { booking_id: pending.data.item.id, method: 'Cash' }, tokens.borrower), 409)
    ok(await api('PUT', `/bookings/${pending.data.item.id}/status`, { status: 'Rejected' }, tokens.owner), 200)
    const cancel = await api('POST', '/bookings', { resource_id: ids.resource, start_at: at(80), end_at: at(81) }, tokens.borrower); ok(cancel, 201)
    ok(await api('PUT', `/bookings/${cancel.data.item.id}/cancel`, {}, tokens.borrower), 200)
  })
  await check('favourites, reports, notifications and reminder', async () => {
    ok(await api('POST', `/favourites/${ids.resource}`, {}, tokens.borrower), 201)
    ok(await api('POST', `/favourites/${ids.resource}`, {}, tokens.borrower), 201)
    const fav = await api('GET', '/favourites/ids', undefined, tokens.borrower); ok(fav, 200); assert.ok(fav.data.ids.includes(ids.resource))
    ok(await api('DELETE', `/favourites/${ids.resource}`, undefined, tokens.borrower), 200)
    ok(await api('POST', '/reports', { resource_id: ids.resource, reason: 'Other', details: 'QA report' }, tokens.borrower), 201)
    const b = await api('POST', '/bookings', { resource_id: ids.resource, start_at: at(12), end_at: at(13) }, tokens.borrower); ok(b, 201)
    ok(await api('PUT', `/bookings/${b.data.item.id}/status`, { status: 'Approved' }, tokens.owner), 200)
    const first = await api('GET', '/notifications/my', undefined, tokens.borrower); ok(first, 200)
    const n = first.data.items.filter((x) => x.type === 'Reminder').length; assert.ok(n >= 1)
    const second = await api('GET', '/notifications/my', undefined, tokens.borrower); ok(second, 200); assert.equal(second.data.items.filter((x) => x.type === 'Reminder').length, n)
    ok(await api('PUT', '/notifications/read-all', {}, tokens.owner), 200)
  })
  await check('analytics and recommendations', async () => {
    const d = await api('GET', '/analytics/dashboard', undefined, tokens.owner); ok(d, 200); for (const key of ['listed','available','activeBookings','pendingRequests']) assert.equal(typeof d.data.metrics[key], 'number')
    const demand = await api('GET', '/analytics/demand', undefined, tokens.owner); ok(demand, 200); assert.ok(Array.isArray(demand.data.byWeekday)); assert.ok(Array.isArray(demand.data.byMonth))
    const rec = await api('GET', '/analytics/recommendations', undefined, tokens.borrower); ok(rec, 200); assert.equal(rec.data.engine, 'local-scoring')
    const located = await api('GET', '/analytics/recommendations?lat=18.559&lng=73.7868', undefined, tokens.borrower); ok(located, 200); assert.equal(located.data.has_location, true)
  })
  await check('admin and restricted role', async () => {
    const perms = await pool.query(`SELECT current_user AS username, has_table_privilege(current_user,'acrep.categories','INSERT') AS insert_category, has_table_privilege(current_user,'acrep.users','DELETE') AS delete_user`)
    assert.equal(perms.rows[0].username, 'acrep_app'); assert.equal(perms.rows[0].insert_category, 0); assert.equal(perms.rows[0].delete_user, 0)
    assert.equal((await pool.query(`SELECT has_column_privilege(current_user,'acrep.users','role','UPDATE') AS can_update_role`)).rows[0].can_update_role, 0)
    await assert.rejects(pool.query(`UPDATE users SET role='admin' WHERE id=$1 AND email=$2`, [ids.both, users.find((x) => x.id === ids.both).email]), { code: '42501' })
    await ownerPool.query(`UPDATE users SET role='admin' WHERE id=$1 AND email=$2`, [ids.both, users.find((x) => x.id === ids.both).email])
    try {
      ok(await api('GET', '/admin/summary', undefined, tokens.both), 200)
      const reports = await api('GET', '/admin/reports', undefined, tokens.both); ok(reports, 200)
      const report = reports.data.items.find((x) => x.resource_id === ids.resource); assert.ok(report)
      ok(await api('PUT', `/admin/reports/${report.id}`, { status: 'Resolved' }, tokens.both), 200)
      ok(await api('PUT', `/admin/resources/${ids.resource}/moderation`, { is_suspended: 1 }, tokens.both), 200)
      ok(await api('GET', `/resources/${ids.resource}`), 404)
      ok(await api('PUT', `/admin/resources/${ids.resource}/moderation`, { is_suspended: 0 }, tokens.both), 200)
      ok(await api('PUT', `/admin/users/${ids.borrower}/status`, { is_active: 0 }, tokens.both), 200)
      ok(await api('GET', '/auth/me', undefined, tokens.borrower), 401)
      ok(await api('PUT', `/admin/users/${ids.borrower}/status`, { is_active: 1 }, tokens.both), 200)
    } finally {
      await pool.query(`UPDATE resources SET is_suspended=FALSE WHERE id=$1`, [ids.resource])
      await pool.query(`UPDATE users SET is_active=TRUE WHERE id=$1`, [ids.borrower])
      await ownerPool.query(`UPDATE users SET role='user' WHERE id=$1`, [ids.both])
    }
    ok(await api('GET', '/admin/summary', undefined, tokens.both), 403)
  })
  await check('availability and resource delete', async () => {
    const r = await api('POST', '/resources', { ...body, name: `${tag} Disposable` }, tokens.owner); ok(r, 201)
    ok(await api('PUT', `/resources/${r.data.id}/availability`, { availability_status: 'Unavailable' }, tokens.owner), 200)
    ok(await api('DELETE', `/resources/${r.data.id}`, undefined, tokens.owner), 200)
    ok(await api('GET', `/resources/${r.data.id}`), 404)
  })
} catch (e) { results.push({ name: 'suite setup', result: 'BLOCKED', reason: e.message.slice(0, 100) }) }
finally {
  // The restricted runtime role cannot delete users. QA rows remain uniquely tagged.
  server.kill()
  await pool.end()
  await ownerPool.end()
  console.log(JSON.stringify({ tag, results, qaUserIds: users.map((u) => u.id) }))
  if (results.some((x) => x.result !== 'PASS')) process.exitCode = 1
}
