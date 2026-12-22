// Read-only HTTP checks against a separately started local API (default port 5100).
import assert from 'node:assert/strict'
const base = process.env.ACREP_SMOKE_API_URL || 'http://127.0.0.1:5100'
const health = await fetch(base + '/api/health', { headers: { Origin: 'http://localhost:5173' } })
assert.equal(health.status, 200)
assert.equal(health.headers.get('access-control-allow-origin'), 'http://localhost:5173')
assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
assert.equal(health.headers.has('x-powered-by'), false)
const blockedOrigin = await fetch(base + '/api/health', { headers: { Origin: 'http://untrusted.invalid' } })
assert.equal(blockedOrigin.headers.has('access-control-allow-origin'), false)
const oversized = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ padding: 'x'.repeat(110000) }) })
assert.equal(oversized.status, 413)
let last
for (let i = 0; i < 20; i++) last = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
assert.equal(last.status, 429)
assert.ok(last.headers.has('retry-after'))
console.log(JSON.stringify({ headers: 'pass', cors: 'pass', bodyLimit: 'pass', authRateLimit: 'pass' }))
