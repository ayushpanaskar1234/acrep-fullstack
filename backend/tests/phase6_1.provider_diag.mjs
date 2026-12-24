// Opt-in diagnosis for synthetic prompts. Never prints keys, headers, URLs, or JWTs.
import 'dotenv/config'
import { generateDescription, interpretSearch } from '../src/services/ai.js'

if (process.env.ACREP_LIVE_AI_TEST !== '1') throw new Error('Set ACREP_LIVE_AI_TEST=1 to run live provider checks')
const observations = []
const fetcher = async (url, options) => {
  try {
    const response = await fetch(url, options)
    const body = await response.clone().json().catch(() => null)
    observations.push({ status: response.status, content: body?.choices?.[0]?.message?.content?.slice(0, 500) ?? null,
      provider_error_type: body?.error?.status ?? null })
    return response
  } catch (error) {
    observations.push({ transport_error: error?.name || 'unknown' })
    throw error
  }
}
const description = await generateDescription({ name: 'Cordless drill', category: 'Power Tools', address: 'Baner, Pune' }, { fetcher })
const search = await interpretSearch('parking in Pune', ['EV Chargers','Parking','Power Tools','Washing Machines','Printers','Solar Energy','Other'], { fetcher })
console.log(JSON.stringify({ observations, description_source: description.source, search_source: search.source }))
