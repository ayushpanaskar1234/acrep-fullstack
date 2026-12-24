// Opt-in, read-only provider check. Never prints keys, JWTs, or database URLs.
import 'dotenv/config'
import assert from 'node:assert/strict'

if (process.env.ACREP_LIVE_AI_TEST !== '1') throw new Error('Set ACREP_LIVE_AI_TEST=1 to run live provider checks')
if (!process.env.AI_BASE_URL || !process.env.AI_API_KEY || !process.env.AI_MODEL) throw new Error('Complete backend AI settings before running')
const base = new URL(process.env.ACREP_API_URL || 'http://127.0.0.1:5001')
if (base.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(base.hostname)) throw new Error('A local backend URL is required')
const request = async (path, body, token) => {
  const response = await fetch(new URL('/api' + path, base), { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })
  const data = await response.json()
  assert.equal(response.status, 200, `${path} returned HTTP ${response.status}`)
  return data
}

const search = await request('/intelligence/search/interpret', { text: 'Find an EV charger under ₹100 per hour in Pune' })
assert.equal(search.filters.category, 'EV Chargers')
assert.equal(search.filters.max_price, 100)
assert.equal(search.source, 'external-ai', 'Gemini search used a local fallback')
const output = { search: { source: search.source, filters: search.filters } }

if (!process.env.DEMO_PASSWORD) throw new Error('DEMO_PASSWORD is required for read-only authenticated checks')
const login = await request('/auth/login', { email: 'owner1@acrep.demo', password: process.env.DEMO_PASSWORD })
assert.ok(login.token)
const description = await request('/intelligence/description', { name: 'Cordless drill', category_id: 3, address: 'Baner, Pune' }, login.token)
assert.ok(description.editable)
assert.match(description.description, /Cordless drill/i)
assert.equal(description.source, 'external-ai', 'Gemini description used a local fallback')
output.description = { source: description.source, length: description.description.length }

const recommendationResponse = await fetch(new URL('/api/analytics/recommendations?q=parking%20in%20Pune', base), { headers: { Authorization: `Bearer ${login.token}` } })
assert.equal(recommendationResponse.status, 200)
const recommendations = await recommendationResponse.json()
output.recommendations = { engine: recommendations.engine, interpretation_source: recommendations.interpretation_source,
  result_count: recommendations.items.length, first_reasons: recommendations.items[0]?.reasons ?? [] }
console.log(JSON.stringify(output))
