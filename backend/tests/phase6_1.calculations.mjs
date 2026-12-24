// Read-only live calculation audit. Outputs aggregates only, never credentials.
import 'dotenv/config'
import assert from 'node:assert/strict'

const base = new URL(process.env.ACREP_API_URL || 'http://127.0.0.1:5000')
if (base.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(base.hostname)) throw new Error('A local backend URL is required')
if (!process.env.DEMO_PASSWORD) throw new Error('DEMO_PASSWORD is required for authenticated read-only checks')
const post = async (path, body, token) => {
  const r = await fetch(new URL('/api' + path, base), { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })
  assert.equal(r.status, 200, `${path}: HTTP ${r.status}`)
  return r.json()
}
const login = await post('/auth/login', { email: 'owner1@acrep.demo', password: process.env.DEMO_PASSWORD })
const get = async (path) => {
  const r = await fetch(new URL('/api' + path, base), { headers: { Authorization: `Bearer ${login.token}` } })
  assert.equal(r.status, 200, `${path}: HTTP ${r.status}`)
  return r.json()
}
const demand = await get('/analytics/demand')
const totalFromCategories = demand.byCategory.reduce((sum, row) => sum + Number(row.bookings), 0)
assert.equal(demand.insights.historical_bookings, totalFromCategories)
if (demand.forecast.sufficient) {
  assert.equal(demand.forecast.forecast.length, 4)
  assert.ok(demand.forecast.history.length >= 8)
  assert.ok(demand.forecast.backtestMae >= 0)
} else assert.ok(demand.forecast.reason)
const pricing = await post('/intelligence/pricing', { category_id: 3, address: 'Baner, Pune' }, login.token)
assert.equal(pricing.source, 'local-comparables')
if (pricing.suggestion.sufficient) {
  const s = pricing.suggestion
  assert.ok(s.comparable_count > 0 && s.low <= s.midpoint && s.midpoint <= s.high)
}
console.log(JSON.stringify({ demand: { ...demand.insights, forecast_sufficient: demand.forecast.sufficient,
  forecast_method: demand.forecast.method ?? null, forecast_reason: demand.forecast.reason ?? null,
  forecast_next_four_weeks: demand.forecast.forecast ?? null, includes_demo_data: demand.includesDemoData },
pricing: pricing.suggestion }))
