// Opt-in live invalid-credential check with a deliberately fake key; no real key is sent or printed.
import 'dotenv/config'
import assert from 'node:assert/strict'
import { config } from '../src/config.js'
import { interpretSearch } from '../src/services/ai.js'

if (process.env.ACREP_LIVE_AI_TEST !== '1') throw new Error('Set ACREP_LIVE_AI_TEST=1 to run live provider checks')
let status = null
const fetcher = async (url, options) => {
  const response = await fetch(url, options)
  status = response.status
  return response
}
const result = await interpretSearch('parking in Baner', ['Parking'], { settings: { ...config.ai, apiKey: 'intentionally-invalid-test-key' }, fetcher })
assert.equal(result.source, 'local-rules')
assert.equal(result.filters.category, 'Parking')
assert.ok(status === 400 || status === 401 || status === 403, `Expected provider auth rejection, got ${status}`)
console.log(JSON.stringify({ provider_status: status, fallback_source: result.source }))
