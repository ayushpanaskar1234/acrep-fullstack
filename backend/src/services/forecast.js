const WEEK = 7 * 24 * 3600 * 1000
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length
export function weeklyBuckets(dates, now, weeks) {
  const counts = new Array(weeks).fill(0) // index 0 = oldest week
  for (const d of dates) { const age = Math.floor((now - new Date(d)) / WEEK); if (age >= 0 && age < weeks) counts[weeks - 1 - age]++ }
  return counts
}
// Transparent baseline: moving average of recent weekly booking counts, with a backtested MAE.
export function baselineForecast(dates, now = new Date(), { minWeeks = 8, minBookings = 20, horizon = 4, window = 4 } = {}) {
  const past = dates.map((d) => new Date(d)).filter((d) => d <= now)
  if (past.length < minBookings) return { sufficient: false, reason: `Needs at least ${minBookings} past bookings; found ${past.length}.` }
  const spanWeeks = Math.floor((now - Math.min(...past)) / WEEK)
  if (spanWeeks < minWeeks) return { sufficient: false, reason: `Needs at least ${minWeeks} weeks of history; found ${spanWeeks}.` }
  const weeks = Math.min(spanWeeks, 26)
  const history = weeklyBuckets(past, now, weeks)
  const errs = []
  for (let i = window; i < history.length; i++) errs.push(Math.abs(history[i] - mean(history.slice(i - window, i))))
  const level = Math.round(mean(history.slice(-window)) * 10) / 10
  return { sufficient: true, method: `${window}-week moving average (flat projection)`, weeks, history, forecast: new Array(horizon).fill(level), backtestMae: Math.round(mean(errs) * 100) / 100 }
}

export function demandInsights(byCategory, byMonth, byHour) {
  const total = byCategory.reduce((sum, row) => sum + Number(row.bookings || 0), 0)
  const top = [...byCategory].filter((row) => Number(row.bookings) > 0).sort((a, b) => Number(b.bookings) - Number(a.bookings))[0]
  const peak = [...byHour].filter((row) => Number(row.bookings) > 0).sort((a, b) => Number(b.bookings) - Number(a.bookings))[0]
  const months = [...byMonth].sort((a, b) => String(a.ym).localeCompare(String(b.ym)))
  const recent = months.at(-1), previous = months.at(-2)
  const trend = recent && previous && Number(previous.bookings) > 0
    ? { from: previous.ym, to: recent.ym, change_percent: Math.round((Number(recent.bookings) - Number(previous.bookings)) / Number(previous.bookings) * 100) }
    : null
  return { historical_bookings: total, top_category: top ? { name: top.name, bookings: Number(top.bookings) } : null,
    peak_hour_utc: peak ? { hour: Number(peak.hr), bookings: Number(peak.bookings) } : null, trend }
}
