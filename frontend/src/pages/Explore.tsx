import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronDown, LocateFixed, Search, SlidersHorizontal, X } from 'lucide-react'
import { api, qs } from '../lib/api'
import type { Category, Resource } from '../lib/types'
import { useAsync, useFavourites, useGeolocation } from '../lib/hooks'
import ResourceCard from '../components/ResourceCard'
import { Button, Card, Empty, ErrorState, PageTitle, SkeletonCard, inputCls } from '../components/ui'

const blank = { q: '', category_id: '', min_price: '', max_price: '', min_rating: '', availability: '', location: '', sort: 'relevance', radius_km: '' }
interface Interpretation { source: 'external-ai' | 'local-rules'; filters: { category: string | null; max_price: number | null; min_rating: number | null; location: string | null; near_me: boolean; sort: string; keywords: string[] } }
export default function Explore() {
  const [params] = useSearchParams()
  const [f, setF] = useState({ ...blank, q: params.get('q') ?? '', category_id: params.get('category_id') ?? '' })
  const [dq, setDq] = useState(f.q); const [page, setPage] = useState(1)
  const [showFilters, setShowFilters] = useState(false)
  const [natural, setNatural] = useState(''); const [interpreting, setInterpreting] = useState(false); const [interpretation, setInterpretation] = useState(''); const [interpretError, setInterpretError] = useState(''); const [pendingCategory, setPendingCategory] = useState<string | null>(null)
  const geo = useGeolocation(); const fav = useFavourites()
  useEffect(() => { const t = setTimeout(() => setDq(f.q), 300); return () => clearTimeout(t) }, [f.q])
  useEffect(() => { setF((old) => ({ ...old, category_id: params.get('category_id') ?? '', q: params.get('q') ?? '' })); setPage(1) }, [params])
  const cats = useAsync(() => api.get<{ items: Category[] }>('/categories'), [])
  useEffect(() => {
    if (!pendingCategory || !cats.data) return
    const categoryId = cats.data.items.find((c) => c.name === pendingCategory)?.id
    if (categoryId) setF((old) => ({ ...old, category_id: String(categoryId) }))
    else setInterpretError(`The suggested category “${pendingCategory}” is unavailable. Other search filters are still active.`)
    setPendingCategory(null)
  }, [pendingCategory, cats.data])
  const { data, loading, error, reload } = useAsync(() => api.get<{ items: Resource[]; total: number; page_size: number }>('/resources' + qs({ ...f, q: dq, lat: geo.pos?.[0], lng: geo.pos?.[1], page })), [dq, f.category_id, f.min_price, f.max_price, f.min_rating, f.availability, f.location, f.sort, f.radius_km, geo.pos, page])
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { if (k === 'category_id') setPendingCategory(null); setPage(1); setF((old) => ({ ...old, [k]: e.target.value })) }
  const clear = () => { setPendingCategory(null); setF(blank); setDq(''); setNatural(''); setInterpretation(''); setInterpretError(''); setPage(1); geo.setPos(null) }
  const interpret = async () => {
    if (natural.trim().length < 3) { setInterpretError('Enter a short search request first.'); return }
    setInterpreting(true); setInterpretError('')
    try {
      const result = await api.post<Interpretation>('/intelligence/search/interpret', { text: natural.trim() })
      const x = result.filters
      const categoryId = cats.data?.items.find((c) => c.name === x.category)?.id
      setPendingCategory(x.category && !cats.data ? x.category : null)
      if (x.category && cats.data && !categoryId) setInterpretError(`The suggested category “${x.category}” is unavailable. Other search filters are still active.`)
      setF({ ...blank, q: x.keywords.join(' '), category_id: categoryId ? String(categoryId) : '', max_price: x.max_price == null ? '' : String(x.max_price), min_rating: x.min_rating == null ? '' : String(x.min_rating), location: x.location ?? '', sort: x.sort })
      setPage(1); setShowFilters(true)
      setInterpretation((result.source === 'external-ai' ? 'An external AI model interpreted your words. ' : 'Local language rules interpreted your words. ') + (x.category && !cats.data ? 'The category filter will apply when categories load; other filters are active now.' : 'The structured filters below control the search.'))
      if (x.near_me) geo.request()
    } catch (e) { setInterpretError((e as Error).message) } finally { setInterpreting(false) }
  }
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1
  const category = cats.data?.items.find((c) => String(c.id) === f.category_id)?.name
  const active = [[f.q, `Search: ${f.q}`, 'q'], [f.category_id, category ?? 'Category', 'category_id'], [f.min_price, `From ₹${f.min_price}`, 'min_price'], [f.max_price, `To ₹${f.max_price}`, 'max_price'], [f.min_rating, `Rated ${f.min_rating}+`, 'min_rating'], [f.availability, f.availability, 'availability'], [f.location, f.location, 'location'], [geo.pos && f.radius_km, `Within ${f.radius_km} km`, 'radius_km']].filter(([value]) => !!value) as [string, string, keyof typeof blank][]
  return <div><PageTitle title="Explore resources" sub="Discover resources shared around you" />
    <Card className="mb-5 space-y-4"><div className="flex items-center justify-between gap-2 text-sm font-semibold text-slate-700"><span className="flex items-center gap-2"><SlidersHorizontal size={17} className="text-teal-700" /> Search and filters</span><button type="button" aria-expanded={showFilters} onClick={() => setShowFilters((x) => !x)} className="inline-flex items-center gap-1 text-teal-800 md:hidden">{showFilters ? 'Hide' : 'Filters'}<ChevronDown size={15} className={showFilters ? 'rotate-180' : ''} /></button></div>
      <div className="rounded-xl border border-teal-100 bg-teal-50 p-3"><label className="text-xs font-semibold text-teal-900" htmlFor="natural-search">Describe what you need</label><div className="mt-1 flex flex-col gap-2 sm:flex-row"><input id="natural-search" className={inputCls} placeholder="Find an EV charger under ₹100 per hour in Pune" value={natural} maxLength={300} onChange={(e) => setNatural(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); interpret() } }} /><Button type="button" busy={interpreting} onClick={interpret}>Interpret search</Button></div><p className="mt-1 text-xs text-slate-600">Optional. Ordinary search still works. If an external AI provider is configured, your search text is sent to it for interpretation.</p>{interpretation && <p className="mt-2 text-xs text-teal-900" role="status">{interpretation}</p>}{interpretError && <p className="mt-2 text-xs text-red-700" role="alert">{interpretError}</p>}</div>
      <div className="relative"><Search size={18} className="absolute left-3 top-3 text-slate-400" /><input className={`${inputCls} pl-10`} placeholder="Search by name or description" aria-label="Search resources" value={f.q} onChange={set('q')} /></div>
      {cats.error && <p className="text-sm text-red-700" role="alert">Categories are unavailable. <button type="button" className="font-semibold underline" onClick={() => cats.reload()}>Retry categories</button></p>}
      <div className={`${showFilters ? 'grid' : 'hidden'} gap-3 md:grid md:grid-cols-2 lg:grid-cols-4`}><label className="text-xs font-medium text-slate-600">Category<select className={`${inputCls} mt-1`} value={f.category_id} onChange={set('category_id')}><option value="">All categories</option>{cats.data?.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="text-xs font-medium text-slate-600">Availability<select className={`${inputCls} mt-1`} value={f.availability} onChange={set('availability')}><option value="">Any availability</option><option>Available</option><option>Booked</option><option>Unavailable</option></select></label>
        <label className="text-xs font-medium text-slate-600">Minimum ₹/hr<input className={`${inputCls} mt-1`} type="number" min="0" placeholder="No minimum" value={f.min_price} onChange={set('min_price')} /></label>
        <label className="text-xs font-medium text-slate-600">Maximum ₹/hr<input className={`${inputCls} mt-1`} type="number" min="0" placeholder="No maximum" value={f.max_price} onChange={set('max_price')} /></label>
        <label className="text-xs font-medium text-slate-600">Minimum rating<select className={`${inputCls} mt-1`} value={f.min_rating} onChange={set('min_rating')}><option value="">Any rating</option><option value="3">3+ stars</option><option value="4">4+ stars</option><option value="4.5">4.5+ stars</option></select></label>
        <label className="text-xs font-medium text-slate-600 lg:col-span-2">Area or address<input className={`${inputCls} mt-1`} placeholder="e.g. Baner" value={f.location} onChange={set('location')} /></label>
        <label className="text-xs font-medium text-slate-600">Sort by<select className={`${inputCls} mt-1`} value={f.sort} onChange={set('sort')}><option value="relevance">Recommended order</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="rating">Highest rated</option><option value="distance" disabled={!geo.pos}>Nearest first</option></select></label>
        <div className="flex items-end gap-2"><Button variant="outline" onClick={geo.request} busy={geo.busy}><LocateFixed size={15} />{geo.pos ? 'Location on' : 'Use my location'}</Button>{geo.pos && <select className={`${inputCls} max-w-28`} aria-label="Distance filter" value={f.radius_km} onChange={set('radius_km')}><option value="">Any</option><option value="2">2 km</option><option value="5">5 km</option><option value="10">10 km</option><option value="25">25 km</option></select>}</div>
      </div>{active.length > 0 && <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">{active.map(([, label, key]) => <button key={key} type="button" onClick={() => setF((old) => ({ ...old, [key]: '' }))} className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100">{label}<X size={12} /></button>)}<button type="button" onClick={clear} className="text-xs font-semibold text-slate-600 underline hover:text-teal-800">Clear all</button></div>}
    </Card>
    <div className="mb-4 flex items-center justify-between"><p className="text-sm font-medium text-slate-600" aria-live="polite">{data ? `${data.total} ${data.total === 1 ? 'resource' : 'resources'} found` : loading ? 'Finding resources…' : ''}</p></div>
    {loading ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[1,2,3,4,5,6].map((n) => <SkeletonCard key={n} />)}</div> : error ? <ErrorState text={error} retry={reload} /> : !data?.items.length ? <Empty text="No resources match these filters." action={<Button variant="outline" onClick={clear}>Clear filters</Button>} /> : <>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{data.items.map((r) => <ResourceCard key={r.id} r={r} fav={fav.ids.has(r.id)} onFav={fav.toggle} />)}</div>
      <div className="mt-7 flex items-center justify-center gap-3 text-sm"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span>Page {page} of {pages}</span><Button variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button></div></>}
  </div>
}
