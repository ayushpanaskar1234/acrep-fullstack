import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { api, qs } from '../lib/api'
import type { Category, Resource } from '../lib/types'
import { useAsync, useGeolocation } from '../lib/hooks'
import ResourceCard from '../components/ResourceCard'
import { Badge, Button, Card, Empty, ErrorState, Field, PageTitle, Spinner, inputCls } from '../components/ui'
import { toIso } from '../lib/format'
interface Resp { engine: string; ai_configured: boolean; ai_used: boolean; has_location: boolean; has_history: boolean; budget_source: string; interpretation_source: string; items: { resource: Resource; score: number; reasons: string[] }[] }
export default function Recommendations() {
  const geo = useGeolocation(); const cats = useAsync(() => api.get<{ items: Category[] }>('/categories'), [])
  const [f, setF] = useState({ q: '', category_id: '', max_price: '', date: '', start: '', end: '' }); const [applied, setApplied] = useState(f)
  const { data, loading, error, reload } = useAsync(() => api.get<Resp>('/analytics/recommendations' + qs({ q: applied.q, category_id: applied.category_id, max_price: applied.max_price, lat: geo.pos?.[0], lng: geo.pos?.[1],
    start_at: applied.date && applied.start && applied.end ? toIso(applied.date, applied.start) : '', end_at: applied.date && applied.start && applied.end ? toIso(applied.date, applied.end) : '' })), [applied, geo.pos])
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  return (
    <div><PageTitle title="Recommended for you" sub="Personalized local ranking from your activity and filters, with explanations for each result" />
      <Card className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="sm:col-span-2"><Field label="What are you looking for?"><input className={inputCls} placeholder="e.g. cheap EV charger near me" value={f.q} onChange={set('q')} /></Field><p className="mt-1 text-xs text-slate-500">If external AI is configured, this text may be sent to it for filter interpretation; ranking stays local.</p></div>
        <Field label="Category"><select className={inputCls} value={f.category_id} onChange={set('category_id')}><option value="">Any</option>{cats.data?.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Max ₹/hr"><input className={inputCls} type="number" min="0" value={f.max_price} onChange={set('max_price')} /></Field>
        <Field label="Date"><input className={inputCls} type="date" value={f.date} onChange={set('date')} /></Field><Field label="From"><input className={inputCls} type="time" value={f.start} onChange={set('start')} /></Field><Field label="To"><input className={inputCls} type="time" value={f.end} onChange={set('end')} /></Field>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2 xl:col-span-2"><Button onClick={() => setApplied(f)}><Sparkles size={14} />Recommend</Button><Button variant="outline" onClick={geo.request} busy={geo.busy}>{geo.pos ? 'Location on' : 'Use location'}</Button></div></Card>
      {loading ? <Spinner /> : error ? <ErrorState text={error} retry={reload} /> : !data?.items.length ? <Empty text="No matching resources yet. Try loosening your filters." /> : <>
        <p className="mb-3 rounded-xl border border-teal-100 bg-teal-50 p-3 text-sm text-teal-900"><Badge tone="Completed">Rule-based ranking</Badge> {data.ai_used ? 'An external AI model interpreted your words; ranking still uses local rules.' : data.interpretation_source === 'local-rules' ? 'Local language rules interpreted your words; ranking uses local rules.' : 'Ranking uses local rules, not an external model.'} {!data.has_history && ' New account: suggestions use available listings and your chosen filters until you build booking history.'} {data.budget_source === 'booking-history' && ' A typical budget was estimated from your past bookings.'} {!data.has_location && ' Share your location to include distance.'}</p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.items.map(({ resource, score, reasons }) => (
          <div key={resource.id} className="space-y-2"><ResourceCard r={resource} /><Card className="text-sm"><p className="mb-1 font-medium">Why this? <span className="font-normal text-slate-600">(score {score})</span></p>{reasons.length ? <ul className="list-disc pl-5 text-slate-600">{reasons.map((r) => <li key={r}>{r}</li>)}</ul> : <p className="text-slate-500">Available now.</p>}</Card></div>))}</div></>}
    </div>)
}
