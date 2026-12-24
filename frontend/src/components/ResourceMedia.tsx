import { useEffect, useState } from 'react'
import type { Resource } from '../lib/types'

const art: Record<string, string> = {
  'EV Chargers': '/demo/ev-chargers.jpg', Parking: '/demo/parking.jpg',
  'Power Tools': '/demo/power-tools.jpg', 'Washing Machines': '/demo/washing-machines.jpg',
  Printers: '/demo/printers.jpg', 'Solar Energy': '/demo/solar-energy.jpg', Other: '/demo/other.jpg',
}
export const categoryArt = (category: string) => art[category] ?? art.Other

export default function ResourceMedia({ resource, className = '', eager = false }: { resource: Resource; className?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [resource.image_url])
  const illustrative = !resource.image_url || failed
  return <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
    <img src={illustrative ? categoryArt(resource.category) : resource.image_url!} alt={illustrative ? `Illustrative ${resource.category.toLowerCase()} image` : `Photo of ${resource.name}`} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(true)} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.025]" />
    {illustrative && <span className="absolute bottom-2 left-2 rounded-md bg-slate-950/75 px-2 py-1 text-[10px] font-medium text-white">Illustrative image</span>}
  </div>
}
