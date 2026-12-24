import test from 'node:test'
import assert from 'node:assert/strict'
import { localSearchFilters, interpretSearch, parseSearchQuery, generateDescription } from '../src/services/ai.js'
import { scoreResource } from '../src/services/recommend.js'
import { baselineForecast, demandInsights } from '../src/services/forecast.js'
import { suggestPrice } from '../src/services/pricing.js'

const categories = ['EV Chargers', 'Parking', 'Power Tools', 'Washing Machines', 'Printers', 'Solar Energy', 'Other']
const settings = { baseUrl: 'http://localhost:9000', apiKey: 'test-only', model: 'test-model' }
const reply = (content) => async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 })

test('local natural language parsing extracts category, budget and city', () => {
  const x = localSearchFilters('Find an EV charger under ₹100 per hour in Pune', categories)
  assert.equal(x.category, 'EV Chargers'); assert.equal(x.max_price, 100); assert.equal(x.location, 'Pune')
  const y = localSearchFilters('Show affordable parking in Baner', categories)
  assert.equal(y.category, 'Parking'); assert.equal(y.sort, 'price_asc'); assert.equal(y.location, 'Baner')
  const z = localSearchFilters('Find highly rated power tools near me', categories)
  assert.equal(z.category, 'Power Tools'); assert.equal(z.min_rating, 4); assert.equal(z.near_me, true)
})
test('external parsing is validated and never returns SQL', async () => {
  const good = await parseSearchQuery('parking', categories, { settings, fetcher: reply('{"category":"Parking","max_price":50,"keywords":[],"location":"Baner","sort":"price_asc"}') })
  assert.equal(good.category, 'Parking'); assert.equal(good.max_price, 50)
  const bad = await parseSearchQuery('parking', categories, { settings, fetcher: reply('{"category":"DROP TABLE users","max_price":-1,"keywords":["x; DELETE FROM users"]}') })
  assert.equal(bad, null)
  const malformed = await parseSearchQuery('parking', categories, { settings, fetcher: reply('not json') })
  assert.equal(malformed, null)
})
test('missing credentials, malformed provider and timeout fall back to local rules', async () => {
  const empty = await interpretSearch('parking in Baner', categories, { settings: { baseUrl: '', apiKey: '', model: '' } })
  assert.equal(empty.source, 'local-rules'); assert.equal(empty.filters.location, 'Baner')
  const invalid = await interpretSearch('parking in Baner', categories, { settings, fetcher: reply('{}') })
  assert.equal(invalid.source, 'local-rules')
  const timedOut = await interpretSearch('parking in Baner', categories, { settings, timeoutMs: 5,
    fetcher: (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('timeout')), { once: true })) })
  assert.equal(timedOut.source, 'local-rules')
})
test('invalid provider credentials and provider rate limits retain local fallback', async () => {
  for (const status of [401, 429]) {
    const fetcher = async () => new Response(JSON.stringify({ error: { message: 'provider unavailable' } }), { status })
    const search = await interpretSearch('parking in Baner', categories, { settings, fetcher })
    assert.equal(search.source, 'local-rules')
    assert.equal(search.filters.category, 'Parking')
    const description = await generateDescription({ name: 'Cordless drill', category: 'Power Tools', address: 'Baner, Pune' }, { settings, fetcher })
    assert.equal(description.source, 'local-template')
  }
})
test('description fallback remains grounded and editable', async () => {
  const details = { name: 'Cordless drill', category: 'Power Tools', address: 'Baner, Pune' }
  const missing = await generateDescription(details, { settings: { baseUrl: '', apiKey: '', model: '' } })
  assert.equal(missing.source, 'local-template'); assert.match(missing.description, /Cordless drill/)
  const invented = await generateDescription(details, { settings, fetcher: reply('A 500 watt certified drill with free delivery.') })
  assert.equal(invented.source, 'local-template')
  const inventedAvailability = await generateDescription(details, { settings, fetcher: reply('Cordless drill available in the Power Tools category located in Baner, Pune.') })
  assert.equal(inventedAvailability.source, 'local-template')
  const grounded = await generateDescription(details, { settings, fetcher: reply('Cordless drill is listed under Power Tools in Baner, Pune. Please contact the owner to confirm details.') })
  assert.equal(grounded.source, 'external-ai')
  const valid = await generateDescription(details, { settings, fetcher: reply('Cordless drill is a power tools listing in Baner, Pune. Contact the owner through ACREP to confirm details and arrange a suitable time.') })
  assert.equal(valid.source, 'external-ai')
})
test('personalization rewards saved resources and familiar categories while cold start remains valid', () => {
  const resource = { id: 4, category_id: 3, address: 'Baner, Pune', price_per_hour: 40, availability_status: 'Available', review_count: 4, avg_rating: 4.5, completed_bookings: 3 }
  const cold = scoreResource(resource, {})
  const warm = scoreResource(resource, { favouriteIds: new Set([4]), pastCategories: new Set([3]), city: 'Pune', maxPrice: 50 })
  assert.ok(warm.score > cold.score)
  assert.ok(warm.reasons.includes('Saved in your favourites'))
  assert.ok(warm.reasons.some((x) => x.includes('Pune')))
  assert.ok(cold.score > 0)
})
test('smart pricing uses area peers, bounded demand adjustment, and handles no peers', () => {
  const rows = [{ price_per_hour: 40, address: 'Baner, Pune', recent_bookings: 5, is_demo: 0 }, { price_per_hour: 60, address: 'Baner, Pune', recent_bookings: 5, is_demo: 1 }, { price_per_hour: 100, address: 'Aundh, Pune', recent_bookings: 0, is_demo: 0 }]
  const quote = suggestPrice(rows, 'Baner, Pune')
  assert.equal(quote.sufficient, true); assert.equal(quote.scope, 'same category and area'); assert.equal(quote.midpoint, 55); assert.equal(quote.low, 44); assert.equal(quote.high, 66); assert.equal(quote.includes_demo_data, true)
  assert.equal(suggestPrice([], 'Pune').sufficient, false)
})
test('demand insights use observed counts and forecast refuses thin history', () => {
  const insights = demandInsights([{ name: 'Parking', bookings: 8 }, { name: 'Tools', bookings: 4 }], [{ ym: '2026-10', bookings: 4 }, { ym: '2026-11', bookings: 8 }], [{ hr: 9, bookings: 3 }, { hr: 18, bookings: 6 }])
  assert.equal(insights.historical_bookings, 12); assert.equal(insights.top_category.name, 'Parking'); assert.equal(insights.peak_hour_utc.hour, 18); assert.equal(insights.trend.change_percent, 100)
  assert.equal(baselineForecast([new Date('2026-12-20')], new Date('2026-12-22')).sufficient, false)
  assert.equal(demandInsights([], [], []).trend, null)
})
