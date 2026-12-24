// Read-only deployment, CORS, TLS, and rate-limit-header checks.
import assert from 'node:assert/strict'
import https from 'node:https'

const api = 'https://acrep-api-ayushpanaskar1234.onrender.com'
const origin = 'https://acrep-fullstack.vercel.app'
const started = Date.now()
const health = await new Promise((resolve, reject) => {
  https.get(`${api}/api/health`, { headers: { Origin: origin }, timeout: 90000 }, (res) => {
    const tlsAuthorized = res.socket.authorized
    let body = ''
    res.on('data', (chunk) => { body += chunk })
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(body), tlsAuthorized }))
  }).on('error', reject)
})
assert.equal(health.status, 200)
assert.equal(health.body.ok, true)
assert.equal(health.tlsAuthorized, true)
assert.equal(health.headers['access-control-allow-origin'], origin)
assert.equal(health.headers['x-content-type-options'], 'nosniff')
assert.ok(health.headers['strict-transport-security'])
assert.equal(health.headers['x-powered-by'], undefined)

const preflight = await fetch(`${api}/api/resources`, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'GET' }, signal: AbortSignal.timeout(90000) })
assert.equal(preflight.headers.get('access-control-allow-origin'), origin)
assert.ok(preflight.headers.get('access-control-allow-methods')?.includes('GET'))
const bad = await fetch(`${api}/api/health`, { headers: { Origin: 'https://untrusted.invalid' }, signal: AbortSignal.timeout(90000) })
assert.equal(bad.headers.get('access-control-allow-origin'), null)

const ready = await fetch(`${api}/api/ready`, { signal: AbortSignal.timeout(90000) })
assert.equal(ready.status, 200)
assert.equal((await ready.json()).ok, true)
const categories = await fetch(`${api}/api/categories`, { signal: AbortSignal.timeout(90000) })
assert.equal(categories.status, 200)
assert.equal((await categories.json()).items.length, 7)
console.log(JSON.stringify({ health: true, ready: true, categories: 7, cors: true, preflight: preflight.status, tlsCertificateVerified: health.tlsAuthorized, rateLimitPolicyHeaderPresent: Boolean(health.headers['ratelimit-policy'] || health.headers['x-ratelimit-limit']), responseMillis: Date.now() - started }))
