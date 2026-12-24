const round = (n) => Math.round(n * 100) / 100
const median = (values) => { const sorted = [...values].sort((a, b) => a - b); const mid = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2 }

// Informational comparison only. Never writes a listing's price.
export function suggestPrice(comparables, address) {
  const valid = comparables.filter((r) => Number.isFinite(Number(r.price_per_hour)) && Number(r.price_per_hour) > 0 && Number(r.price_per_hour) <= 100000)
  if (!valid.length) return { sufficient: false, reason: 'No comparable listings in this category yet. Set a price you consider fair.' }
  const area = String(address || '').split(',')[0].trim().toLowerCase()
  const local = area.length >= 3 ? valid.filter((r) => String(r.address || '').toLowerCase().includes(area)) : []
  const peers = local.length >= 2 ? local : valid
  const prices = peers.map((r) => Number(r.price_per_hour))
  const base = median(prices)
  const recentBookings = peers.reduce((sum, r) => sum + Math.max(0, Number(r.recent_bookings) || 0), 0)
  const perListing = recentBookings / peers.length
  const factor = perListing >= 5 ? 1.1 : perListing >= 2 ? 1.05 : 1
  const center = round(base * factor)
  return {
    sufficient: true, low: Math.max(1, round(center * 0.8)), high: round(center * 1.2), midpoint: center,
    comparable_count: peers.length, scope: local.length >= 2 ? 'same category and area' : 'same category',
    demand: perListing >= 5 ? 'higher recent booking demand' : perListing >= 2 ? 'moderate recent booking demand' : 'limited recent booking signal',
    includes_demo_data: peers.some((r) => !!r.is_demo),
    explanation: `Based on the median of ${peers.length} ${local.length >= 2 ? 'same-category listings in this area' : 'same-category listings'}${factor > 1 ? ' with a small adjustment for recent bookings' : ''}. This is guidance, not a required price.`,
  }
}
