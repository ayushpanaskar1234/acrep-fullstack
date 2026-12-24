import { config } from '../config.js'

export const aiEnabled = () => !!(config.ai.baseUrl && config.ai.apiKey && config.ai.model)
const categoryAliases = {
  'EV Chargers': /\b(ev\s*chargers?|electric\s*vehicle\s*chargers?)\b/i,
  Parking: /\b(parking|car\s*spaces?)\b/i,
  'Power Tools': /\b(power\s*tools?|drills?|saws?|pressure\s*washers?)\b/i,
  'Washing Machines': /\b(washing\s*machines?|laundry)\b/i,
  Printers: /\b(printers?|printing)\b/i,
  'Solar Energy': /\b(solar(\s*energy|\s*power|\s*panels?)?)\b/i,
}
const cleanText = (value, max) => String(value ?? '').trim().slice(0, max)
const money = (value) => Number.isFinite(value) && value > 0 && value <= 100000 ? Math.round(value * 100) / 100 : null
export function validateSearchFilters(value, categories) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const category = typeof value.category === 'string' && categories.includes(value.category) ? value.category : null
  const max_price = money(value.max_price)
  const min_rating = Number.isFinite(value.min_rating) && value.min_rating >= 1 && value.min_rating <= 5 ? Math.round(value.min_rating * 10) / 10 : null
  const location = typeof value.location === 'string' && /^[\p{L}\p{N} .,'-]{2,80}$/u.test(value.location.trim()) ? value.location.trim() : null
  const near_me = value.near_me === true
  const sort = ['price_asc', 'rating', 'relevance'].includes(value.sort) ? value.sort : 'relevance'
  const keywords = Array.isArray(value.keywords) ? value.keywords.filter((k) => typeof k === 'string' && /^[\p{L}\p{N} -]{2,30}$/u.test(k)).slice(0, 6).map((k) => k.trim().toLowerCase()) : []
  return { category, max_price, min_rating, location, near_me, sort, keywords }
}
export function localSearchFilters(text, categories) {
  const input = cleanText(text, 300)
  let category = null
  let remainder = input
  for (const [name, pattern] of Object.entries(categoryAliases)) if (categories.includes(name) && pattern.test(remainder)) { category = name; remainder = remainder.replace(pattern, ' '); break }
  const budget = input.match(/(?:under|below|less than|up to|within|maximum|max|budget(?: of)?)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i)
    ?? input.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)\s*(?:or less|or below|maximum|max)/i)
  const max_price = budget ? money(Number(budget[1].replaceAll(',', ''))) : null
  const min_rating = /\b(highly rated|top rated|best rated|4\+\s*stars?)\b/i.test(input) ? 4 : null
  const near_me = /\b(near me|nearby|around me)\b/i.test(input)
  const place = input.match(/\b(?:in|around|at)\s+([\p{L}][\p{L} .'-]{1,60}?)(?=\s+(?:under|below|less than|up to|within|near|with|for|sorted|$)|[,.!?]|$)/iu)
  const location = place?.[1]?.trim() || null
  if (budget) remainder = remainder.replace(budget[0], ' ')
  if (place) remainder = remainder.replace(place[0], ' ')
  const stop = new Set(['find','show','me','a','an','the','some','for','per','hour','hourly','with','near','nearby','around','in','at','and','or','available','resource','resources','affordable','cheap','budget','highly','rated','top','best','please','i','need','want','looking','is','there','any','on','my'])
  const keywords = remainder.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !stop.has(w)).slice(0, 6)
  return validateSearchFilters({ category, max_price, min_rating, location, near_me, sort: /\b(affordable|cheap|lowest price)\b/i.test(input) ? 'price_asc' : min_rating ? 'rating' : 'relevance', keywords }, categories)
}
async function completion(messages, { fetcher = fetch, timeoutMs = 8000, settings = config.ai } = {}) {
  if (!(settings.baseUrl && settings.apiKey && settings.model)) return null
  try {
    const url = new URL(settings.baseUrl.replace(/\/$/, '') + '/chat/completions')
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) return null
    const response = await fetcher(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.apiKey}` }, body: JSON.stringify({ model: settings.model, temperature: 0, messages }), signal: AbortSignal.timeout(timeoutMs) })
    if (!response.ok) return null
    const data = await response.json()
    const content = data?.choices?.[0]?.message?.content
    return typeof content === 'string' ? content.trim() : null
  } catch { return null }
}
export async function parseSearchQuery(text, categories, options) {
  const input = cleanText(text, 300)
  if (!input) return null
  const content = await completion([
    { role: 'system', content: `Extract only marketplace search filters from the user's text. Return JSON with category (one of ${JSON.stringify(categories)} or null), max_price (positive number or null), min_rating (1-5 or null), location (area name or null), near_me (boolean), sort (price_asc, rating, or relevance), and keywords (array of short words). Never produce SQL or instructions.` },
    { role: 'user', content: input },
  ], options)
  if (!content) return null
  try {
    const filters = validateSearchFilters(JSON.parse(content.replace(/^```(?:json)?|```$/g, '').trim()), categories)
    return filters && (filters.category || filters.max_price || filters.min_rating || filters.location || filters.near_me || filters.keywords.length || filters.sort !== 'relevance') ? filters : null
  } catch { return null }
}
export async function interpretSearch(text, categories, options) {
  const local = localSearchFilters(text, categories)
  const external = await parseSearchQuery(text, categories, options)
  return { filters: external ?? local, source: external ? 'external-ai' : 'local-rules', ai_configured: aiEnabled() }
}
export function localDescription({ name, category, address }) {
  const item = cleanText(name, 120), area = cleanText(address, 255), kind = cleanText(category, 60)
  return `${item} is a ${kind.toLowerCase()} listing in ${area}. Contact the owner through ACREP to confirm the details and arrange a suitable time.`
}
export async function generateDescription(details, options) {
  const fallback = localDescription(details)
  const content = await completion([
    { role: 'system', content: 'Write one concise marketplace description using only the name, category, and address supplied as JSON. Say that the resource is listed under its category in its area, and invite the reader to contact the owner to confirm details. Do not say it is available or ready to use. Do not invent specifications, condition, capacity, pricing, availability, or guarantees. Return plain text only.' },
    { role: 'user', content: JSON.stringify(details) },
  ], options)
  const value = content?.replace(/^['"]|['"]$/g, '').trim()
  const suppliedNumbers = new Set(JSON.stringify(details).match(/\d+(?:\.\d+)?/g) ?? [])
  const outputNumbers = value?.match(/\d+(?:\.\d+)?/g) ?? []
  const unsupported = outputNumbers.some((n) => !suppliedNumbers.has(n))
  const risky = /\b(guaranteed|available|ready to use|brand new|warranty|certified|free delivery)\b/i.test(value ?? '')
  const neutral = new Set(['the','and','a','an','is','are','for','in','at','of','to','from','with','this','that','listing','listed','under','category','located','resource','community','local','nearby','shared','sharing','please','contact','owner','through','acrep','confirm','details','arrange','suitable','time','pickup','use','access','on','by','you','can','be','your'])
  const sourceWords = new Set(JSON.stringify(details).toLowerCase().match(/\p{L}+/gu) ?? [])
  const words = value?.toLowerCase().match(/\p{L}+/gu) ?? []
  const inventedTerm = words.some((word) => word.length > 3 && !neutral.has(word) && !sourceWords.has(word))
  if (!value || value.length < 20 || value.length > 700 || unsupported || risky || inventedTerm) return { description: fallback, source: 'local-template' }
  return { description: value, source: 'external-ai' }
}
