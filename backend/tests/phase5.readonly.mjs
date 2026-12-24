// Read-only Phase 5 API smoke. Never creates or changes database records.
import 'dotenv/config'
import assert from 'node:assert/strict'
const base = new URL(process.env.ACREP_API_URL || 'http://localhost:5000')
if (base.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(base.hostname) || base.username || base.password) throw new Error('Smoke target must be a local HTTP API')
const get = async (path, token) => { const response = await fetch(new URL('/api' + path, base), { headers: token ? { Authorization: `Bearer ${token}` } : {} }); return { status: response.status, data: await response.json() } }
const results = {}
const headers = await fetch(new URL('/api/health', base), { headers: { Origin: 'http://localhost:5173' } })
assert.equal(headers.headers.get('x-content-type-options'), 'nosniff')
assert.equal(headers.headers.has('x-powered-by'), false)
assert.equal(headers.headers.get('access-control-allow-origin'), 'http://localhost:5173')
const blockedOrigin = await fetch(new URL('/api/health', base), { headers: { Origin: 'http://untrusted.invalid' } })
assert.equal(blockedOrigin.headers.has('access-control-allow-origin'), false)
results.securityHeadersAndCors = 'pass'
const health = await get('/health'); assert.equal(health.status, 200); assert.equal(health.data.ok, true); results.health = 'pass'
const ready = await get('/ready'); assert.equal(ready.status, 200); assert.equal(ready.data.ok, true); results.ready = 'pass'
const categories = await get('/categories'); assert.equal(categories.status, 200); assert.equal(categories.data.items.length, 7); results.categories = 'pass'
const resources = await get('/resources'); assert.equal(resources.status, 200); assert.ok(resources.data.items.length); results.resources = 'pass'
const first = resources.data.items[0]
const detail = await get(`/resources/${first.id}`); assert.equal(detail.status, 200); assert.equal(detail.data.item.id, first.id); results.detail = 'pass'
const search = await get(`/resources?q=${encodeURIComponent(first.name)}`); assert.equal(search.status, 200); assert.ok(search.data.items.some((item) => item.id === first.id)); results.search = 'pass'
if (process.env.DEMO_PASSWORD) {
  const response = await fetch(new URL('/api/auth/login', base), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'owner1@acrep.demo', password: process.env.DEMO_PASSWORD }) })
  if (response.status === 200) {
    const auth = await response.json(); const token = auth.token
    for (const [name, path] of Object.entries({ profile: '/auth/me', dashboard: '/analytics/dashboard', ownerBookings: '/bookings/owner', payments: '/payments/my', notifications: '/notifications/my', recommendations: '/analytics/recommendations', demand: '/analytics/demand' })) {
      const value = await get(path, token); assert.equal(value.status, 200, name); results[name] = 'pass'
    }
    results.login = 'pass'
  } else results.login = `unverified (HTTP ${response.status})`
} else results.login = 'unverified (no local demo password)'
console.log(JSON.stringify(results))
