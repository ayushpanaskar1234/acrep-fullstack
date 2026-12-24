import { Link } from 'react-router-dom'
import { Heart, MapPin, Star } from 'lucide-react'
import type { Resource } from '../lib/types'
import { inr } from '../lib/format'
import { Badge, Card } from './ui'
import ResourceMedia from './ResourceMedia'
export default function ResourceCard({ r, fav, onFav }: { r: Resource; fav?: boolean; onFav?: (id: number) => void }) {
  return (
    <Card className="group flex flex-col overflow-hidden p-0 transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative">
        <ResourceMedia resource={r} className="h-48 rounded-t-2xl sm:h-52" />
        {onFav && <button type="button" onClick={() => onFav(r.id)} aria-label={fav ? `Remove ${r.name} from favourites` : `Save ${r.name} to favourites`} aria-pressed={!!fav} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white text-slate-600 shadow-sm transition hover:text-rose-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700"><Heart size={17} className={fav ? 'fill-rose-500 text-rose-500' : ''} /></button>}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-4 pb-4">
        <div className="flex flex-wrap gap-1.5"><Badge tone="Completed">{r.category}</Badge><Badge>{r.availability_status}</Badge>{!!r.is_demo && <Badge tone="demo">Demo data</Badge>}</div>
        <h3 className="text-lg font-semibold leading-tight text-slate-900">{r.name}</h3>
        <p className="flex items-center gap-1 text-xs text-slate-500"><MapPin size={12} />{r.address}{r.distance_km != null && ` · ${Number(r.distance_km).toFixed(1)} km`}</p>
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="font-semibold">{inr(r.price_per_hour)}<span className="text-xs font-normal text-slate-500">/hr</span></span>
          {r.review_count > 0 ? <span className="flex items-center gap-1 text-xs"><Star size={12} className="fill-amber-400 text-amber-400" />{r.avg_rating} ({r.review_count})</span> : <span className="text-xs text-slate-600">No reviews yet</span>}
        </div>
        <Link to={`/resources/${r.id}`} className="mt-1 rounded-lg border border-teal-700 py-2 text-center text-sm font-semibold text-teal-800 transition hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700">View details</Link>
      </div>
    </Card>)
}
