// Read-only live API checks. Run from backend with: node tests/phase8c.live.mjs
import 'dotenv/config'

const base = 'https://acrep-api-ayushpanaskar1234.onrender.com/api'
const password = process.env.DEMO_PASSWORD
if (!password) throw new Error('DEMO_PASSWORD is not configured locally')

async function call(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(90_000),
  })
  if (!response.ok) throw new Error(`${path} returned HTTP ${response.status}`)
  return response.json()
}

const login = await call('/auth/login', {
  method: 'POST',
  body: { email: 'owner2@acrep.demo', password },
})
if (!login.token) throw new Error('Demo login returned no token')

const token = login.token
const [dashboard, recommendations, demand, pricing, description] = await Promise.all([
  call('/analytics/dashboard', { token }),
  call('/analytics/recommendations', { token }),
  call('/analytics/demand', { token }),
  call('/intelligence/pricing', { method: 'POST', body: { category_id: 1, address: 'Pune, Maharashtra' }, token }),
  call('/intelligence/description', { method: 'POST', body: { name: 'Community EV charger', category_id: 1, address: 'Pune, Maharashtra' }, token }),
])

console.log(JSON.stringify({
  login: { ok: true, accountType: login.user?.account_type },
  dashboard: { ok: Boolean(dashboard.metrics), recentCount: dashboard.recent?.length ?? null },
  recommendations: { engine: recommendations.engine, count: recommendations.items?.length ?? null, hasExplanations: recommendations.items?.every((item) => Boolean(item.reasons?.length)) ?? null },
  demand: { forecastSufficient: demand.forecast?.sufficient ?? null, includesDemoData: demand.includesDemoData, categoryCount: demand.byCategory?.length ?? null },
  pricing: { source: pricing.source, hasSuggestion: Boolean(pricing.suggestion) },
  description: { source: description.source, editable: description.editable, textLength: description.description?.length ?? null },
}))
