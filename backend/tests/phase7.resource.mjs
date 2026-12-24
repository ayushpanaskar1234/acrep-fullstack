// Opt-in, one-resource development verification. Run create, edit, cleanup in order.
// Never prints credentials or tokens; cleanup checks the exact owner and QA name.
import 'dotenv/config'
import assert from 'node:assert/strict'
import { pool } from '../src/db.js'

if (process.env.ACREP_DEV_E2E !== '1' || process.env.NODE_ENV === 'production') throw new Error('Explicit development write-test opt-in is required')
if (!process.env.DEMO_PASSWORD) throw new Error('The existing demo password is required')
const action = process.env.ACREP_PHASE7_ACTION
if (!['create', 'edit', 'cleanup'].includes(action)) throw new Error('Set ACREP_PHASE7_ACTION=create, edit, or cleanup')
const base = new URL(process.env.ACREP_API_URL || 'http://127.0.0.1:5000')
if (base.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(base.hostname)) throw new Error('Only a local development API is allowed')
const api = async (method, path, body, token) => {
  const response = await fetch(new URL('/api' + path, base), { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: response.status, data: await response.json().catch(() => null) }
}
const ok = (result, status) => { assert.equal(result.status, status, `HTTP ${result.status}: ${result.data?.error?.message ?? 'unexpected response'}`); return result.data }
const auth = ok(await api('POST', '/auth/login', { email: 'owner1@acrep.demo', password: process.env.DEMO_PASSWORD }), 200)
const owner = auth.user.id, token = auth.token
const tag = 'Phase Seven QA drill'
try {
  if (action === 'create') {
    const { rows: existing } = await pool.query('SELECT id FROM acrep.resources WHERE name LIKE $1', [tag + '%'])
    assert.equal(existing.length, 0, 'A previous tagged resource exists; inspect it before creating another')
    const { rows: [reference] } = await pool.query('SELECT latitude, longitude FROM acrep.resources WHERE id=11 AND address=$1', ['Baner, Pune'])
    assert.ok(reference, 'The known demo location is unavailable')
    const price = ok(await api('POST', '/intelligence/pricing', { category_id: 3, address: 'Baner, Pune' }, token), 200)
    assert.equal(price.source, 'local-comparables'); assert.equal(price.suggestion.sufficient, true)
    const draft = ok(await api('POST', '/intelligence/description', { name: tag, category_id: 3, address: 'Baner, Pune' }, token), 200)
    assert.equal(draft.source, 'external-ai', 'Live AI description was unavailable; no test resource was created')
    const payload = { name: tag, category_id: 3, description: draft.description, price_per_hour: price.suggestion.midpoint,
      address: 'Baner, Pune', latitude: reference.latitude, longitude: reference.longitude, availability_status: 'Available' }
    const created = ok(await api('POST', '/resources', payload, token), 201)
    const detail = ok(await api('GET', `/resources/${created.id}`), 200).item
    assert.equal(detail.owner_id, owner); assert.equal(detail.name, tag)
    assert.equal(detail.price_per_hour, price.suggestion.midpoint); assert.equal(detail.description, draft.description)
    const explore = ok(await api('GET', '/resources?q=Phase%20Seven%20QA'), 200)
    assert.ok(explore.items.some((item) => item.id === created.id))
    const dashboard = ok(await api('GET', '/analytics/dashboard', undefined, token), 200)
    console.log(JSON.stringify({ action, id: created.id, name: detail.name, price: detail.price_per_hour, description_source: draft.source,
      explore_found: true, dashboard_listed: dashboard.metrics.listed }))
  } else {
    const id = Number(process.env.ACREP_PHASE7_ID)
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Set ACREP_PHASE7_ID to the ID returned by create')
    const detail = ok(await api('GET', `/resources/${id}`), 200).item
    assert.equal(detail.owner_id, owner); assert.ok(detail.name === tag || detail.name === tag + ' Updated')
    if (action === 'edit') {
      const payload = { name: tag + ' Updated', category_id: detail.category_id,
        description: detail.description + ' Owner updated this test listing.', price_per_hour: Number(detail.price_per_hour) + 5,
        address: detail.address, latitude: detail.latitude, longitude: detail.longitude,
        availability_status: detail.availability_status, image_url: detail.image_url || undefined }
      ok(await api('PUT', `/resources/${id}`, payload, token), 200)
      const updated = ok(await api('GET', `/resources/${id}`), 200).item
      assert.equal(updated.name, payload.name); assert.equal(updated.price_per_hour, payload.price_per_hour)
      const explore = ok(await api('GET', '/resources?q=Phase%20Seven%20QA'), 200)
      assert.ok(explore.items.some((item) => item.id === id && item.name === payload.name))
      const dashboard = ok(await api('GET', '/analytics/dashboard', undefined, token), 200)
      console.log(JSON.stringify({ action, id, name: updated.name, price: updated.price_per_hour,
        explore_found: true, dashboard_listed: dashboard.metrics.listed }))
    } else {
      const { rows: [check] } = await pool.query(`SELECT
        (SELECT count(*) FROM acrep.bookings WHERE resource_id=$1) bookings,
        (SELECT count(*) FROM acrep.reviews WHERE resource_id=$1) reviews,
        (SELECT count(*) FROM acrep.reports WHERE resource_id=$1) reports,
        (SELECT count(*) FROM acrep.favourites WHERE resource_id=$1) favourites`, [id])
      assert.deepEqual(check, { bookings: 0, reviews: 0, reports: 0, favourites: 0 })
      ok(await api('DELETE', `/resources/${id}`, undefined, token), 200)
      assert.equal((await api('GET', `/resources/${id}`)).status, 404)
      const dashboard = ok(await api('GET', '/analytics/dashboard', undefined, token), 200)
      console.log(JSON.stringify({ action, id, removed: true, dashboard_listed: dashboard.metrics.listed }))
    }
  }
} finally { await pool.end() }
