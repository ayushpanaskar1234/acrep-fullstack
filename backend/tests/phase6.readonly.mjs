// Read-only HTTP verification. Does not create or update application records.
import 'dotenv/config'
import assert from 'node:assert/strict'

const base = new URL(process.env.ACREP_API_URL || 'http://localhost:5000')
if (base.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(base.hostname)) throw new Error('Phase 6 smoke requires a local HTTP API')
async function api(method, path, body, token) {
  const response = await fetch(new URL('/api' + path, base), { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: response.status, data: await response.json() }
}
const ok = (value, code) => { assert.equal(value.status, code, `HTTP ${value.status}`); return value.data }
ok(await api('GET', '/health'), 200); ok(await api('GET', '/ready'), 200)
const cats = ok(await api('GET', '/categories'), 200).items
assert.equal(cats.length, 7)
const samples = [
  ['Find an EV charger under ₹100 per hour in Pune', 'EV Chargers', 100, 'Pune'],
  ['Show affordable parking in Baner', 'Parking', null, 'Baner'],
  ['Find highly rated power tools near me', 'Power Tools', null, null],
]
for (const [text, category, maxPrice, location] of samples) {
  const parsed = ok(await api('POST', '/intelligence/search/interpret', { text }), 200)
  assert.equal(parsed.filters.category, category); assert.equal(parsed.filters.max_price, maxPrice); assert.equal(parsed.filters.location, location)
  assert.ok(['local-rules', 'external-ai'].includes(parsed.source))
}
const rated = ok(await api('GET', '/resources?min_rating=4&sort=rating'), 200)
assert.ok(rated.items.every((item) => item.avg_rating >= 4 && item.review_count > 0))
ok(await api('POST', '/intelligence/search/interpret', { text: 'x' }), 400)
ok(await api('POST', '/intelligence/pricing', { category_id: 3 }), 401)
ok(await api('POST', '/intelligence/description', { name: 'Drill', category_id: 3, address: 'Baner, Pune' }), 401)
if (!process.env.DEMO_PASSWORD) throw new Error('Local demo password is required for authenticated read-only smoke')
const login = ok(await api('POST', '/auth/login', { email: 'owner1@acrep.demo', password: process.env.DEMO_PASSWORD }), 200)
const token = login.token
const borrower = ok(await api('POST', '/auth/login', { email: 'borrower1@acrep.demo', password: process.env.DEMO_PASSWORD }), 200)
ok(await api('POST', '/intelligence/pricing', { category_id: 3 }, borrower.token), 403)
ok(await api('POST', '/intelligence/description', { name: 'Drill', category_id: 3, address: 'Baner, Pune' }, borrower.token), 403)
const category = cats.find((c) => c.name === 'Power Tools')
const price = ok(await api('POST', '/intelligence/pricing', { category_id: category.id, address: 'Baner, Pune' }, token), 200)
assert.equal(price.source, 'local-comparables'); assert.equal(typeof price.suggestion.sufficient, 'boolean')
if (price.suggestion.sufficient) assert.ok(price.suggestion.low <= price.suggestion.midpoint && price.suggestion.midpoint <= price.suggestion.high)
ok(await api('POST', '/intelligence/pricing', { category_id: 99999 }, token), 400)
const description = ok(await api('POST', '/intelligence/description', { name: 'Cordless drill', category_id: category.id, address: 'Baner, Pune' }, token), 200)
assert.ok(['local-template', 'external-ai'].includes(description.source)); assert.equal(description.editable, true); assert.match(description.description, /Cordless drill/)
const rec = ok(await api('GET', '/analytics/recommendations?q=power%20tools', undefined, token), 200)
assert.ok(rec.engine.startsWith('local-scoring')); assert.ok(['local-rules', 'external-ai'].includes(rec.interpretation_source)); assert.ok(Array.isArray(rec.items))
const demand = ok(await api('GET', '/analytics/demand', undefined, token), 200)
assert.equal(typeof demand.insights.historical_bookings, 'number')
console.log(JSON.stringify({ status: 'PASS', categories: cats.length, sampleQueries: samples.length, ratedResources: rated.total, pricingAvailable: price.suggestion.sufficient, descriptionSource: description.source, recommendationEngine: rec.engine, demandInsights: true }))
