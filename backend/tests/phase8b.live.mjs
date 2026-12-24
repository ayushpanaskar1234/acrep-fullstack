// Read-only checks of the approved Render API. Never prints credentials or JWTs.
import 'dotenv/config'
import assert from 'node:assert/strict'

const base = new URL(process.env.ACREP_RENDER_URL || 'https://acrep-api-ayushpanaskar1234.onrender.com')
assert.equal(base.protocol, 'https:')
assert.match(base.hostname, /^[a-z0-9-]+\.onrender\.com$/)
assert.equal(base.username, '')
assert.equal(base.password, '')

async function api(method, path, { body, token, origin } = {}) {
  const response = await fetch(new URL(`/api${path}`, base), {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(origin ? { Origin: origin } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(70000),
  })
  let data
  try { data = await response.json() } catch { data = null }
  return { response, data }
}
function expectStatus(result, expected, label) {
  assert.equal(result.response.status, expected, `${label}: HTTP ${result.response.status}`)
  return result.data
}

const frontendOrigin = 'https://acrep-fullstack.vercel.app'
const health = await api('GET', '/health', { origin: frontendOrigin })
assert.equal(expectStatus(health, 200, 'health').ok, true)
assert.equal(health.response.headers.get('access-control-allow-origin'), frontendOrigin)
assert.equal(health.response.headers.get('x-content-type-options'), 'nosniff')
assert.equal(health.response.headers.has('x-powered-by'), false)
assert.ok(health.response.headers.has('strict-transport-security'))
const blocked = await api('GET', '/health', { origin: 'https://untrusted.invalid' })
assert.equal(blocked.response.headers.has('access-control-allow-origin'), false)

assert.equal(expectStatus(await api('GET', '/ready'), 200, 'ready').ok, true)
const categories = expectStatus(await api('GET', '/categories'), 200, 'categories').items
assert.equal(categories.length, 7)
const resources = expectStatus(await api('GET', '/resources'), 200, 'resources').items
assert.equal(resources.length, 11)
const first = resources[0]
assert.equal(expectStatus(await api('GET', `/resources/${first.id}`), 200, 'resource detail').item.id, first.id)
assert.ok(expectStatus(await api('GET', `/resources?q=${encodeURIComponent(first.name)}`), 200, 'resource search').items.some((item) => item.id === first.id))

expectStatus(await api('GET', '/auth/me', { token: 'invalid-token' }), 401, 'invalid JWT')
expectStatus(await api('POST', '/auth/login', { body: { email: 'owner1@acrep.demo', password: 'deliberately-invalid-password' } }), 401, 'invalid login')
assert.ok(process.env.DEMO_PASSWORD, 'Private local DEMO_PASSWORD is required for read-only login check')
const login = expectStatus(await api('POST', '/auth/login', { body: { email: 'owner1@acrep.demo', password: process.env.DEMO_PASSWORD } }), 200, 'login')
assert.ok(login.token)
assert.equal(expectStatus(await api('GET', '/auth/me', { token: login.token }), 200, 'profile').user.id, login.user.id)

const search = expectStatus(await api('POST', '/intelligence/search/interpret', { body: { text: 'Find an EV charger under ₹100 per hour in Pune' } }), 200, 'natural-language search')
assert.equal(search.filters.category, 'EV Chargers')
assert.equal(search.filters.max_price, 100)
const pricing = expectStatus(await api('POST', '/intelligence/pricing', { body: { category_id: 3, address: 'Baner, Pune' }, token: login.token }), 200, 'pricing')
assert.equal(pricing.source, 'local-comparables')
const description = expectStatus(await api('POST', '/intelligence/description', { body: { name: 'Cordless drill', category_id: 3, address: 'Baner, Pune' }, token: login.token }), 200, 'description')
assert.equal(description.editable, true)
const recommendations = expectStatus(await api('GET', '/analytics/recommendations?q=parking%20in%20Pune', { token: login.token }), 200, 'recommendations')
assert.ok(recommendations.engine.startsWith('local-scoring'))
assert.ok(Array.isArray(recommendations.items))
const demand = expectStatus(await api('GET', '/analytics/demand', { token: login.token }), 200, 'demand')
assert.equal(typeof demand.insights.historical_bookings, 'number')
assert.equal(search.source, 'external-ai', 'Gemini search used a local fallback')
assert.equal(description.source, 'external-ai', 'Gemini description used a local fallback')
assert.equal(recommendations.interpretation_source, 'external-ai', 'Gemini recommendation interpretation used a local fallback')

const summary = {
  status: 'PASS',
  health: true,
  ready: true,
  categories: categories.length,
  resources: resources.length,
  resourceDetailAndSearch: true,
  invalidCredentialsAndJWT: true,
  loginAndProfile: true,
  corsAndSecurityHeaders: true,
  pricingSource: pricing.source,
  pricingSufficient: pricing.suggestion.sufficient,
  demandInsights: true,
  searchSource: search.source,
  descriptionSource: description.source,
  recommendationEngine: recommendations.engine,
  recommendationInterpretationSource: recommendations.interpretation_source,
  recommendationCount: recommendations.items.length,
}
console.log(JSON.stringify(summary))
