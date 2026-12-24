import { ButtonHTMLAttributes, ReactNode, forwardRef, useEffect, useRef } from 'react'
import { Loader2, Inbox, AlertTriangle } from 'lucide-react'
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'outline' | 'danger' | 'ghost'; busy?: boolean }
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = 'primary', busy, className = '', children, disabled, ...p }, ref) {
  const v = { primary: 'bg-teal-700 text-white shadow-sm hover:bg-teal-800', outline: 'border border-slate-300 bg-white text-slate-800 hover:border-teal-500 hover:bg-teal-50', danger: 'bg-red-700 text-white hover:bg-red-800', ghost: 'text-slate-700 hover:bg-slate-100' }[variant]
  return <button {...p} ref={ref} disabled={disabled || busy} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-50 ${v} ${className}`}>{busy && <Loader2 size={14} className="animate-spin" />}{children}</button>
})
export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.035)] ${className}`}>{children}</div>
export const Spinner = () => <div className="flex justify-center py-16" role="status" aria-label="Loading"><Loader2 className="animate-spin text-teal-700" /></div>
export const SkeletonCard = () => <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white" role="status" aria-label="Loading resource"><div className="h-48 animate-pulse bg-slate-200" /><div className="space-y-3 p-5"><div className="h-4 w-24 animate-pulse rounded bg-slate-200" /><div className="h-6 w-3/4 animate-pulse rounded bg-slate-200" /><div className="h-4 w-1/2 animate-pulse rounded bg-slate-200" /></div></div>
export const Empty = ({ text, action }: { text: string; action?: ReactNode }) => <div className="flex flex-col items-center gap-2 py-14 text-center text-slate-500"><Inbox />{text}{action}</div>
export const ErrorState = ({ text, retry }: { text: string; retry?: () => void }) => <div className="flex flex-col items-center gap-2 py-14 text-center text-red-600"><AlertTriangle /><p>{text}</p>{retry && <Button variant="outline" onClick={retry}>Try again</Button>}</div>
const TONES: Record<string, string> = { Available: 'bg-teal-50 text-teal-800', Approved: 'bg-teal-50 text-teal-800', Completed: 'bg-slate-100 text-slate-700', Paid: 'bg-teal-50 text-teal-800', Booked: 'bg-amber-50 text-amber-800', Pending: 'bg-amber-50 text-amber-800', Unavailable: 'bg-slate-100 text-slate-600', Rejected: 'bg-red-50 text-red-700', Cancelled: 'bg-red-50 text-red-700', Failed: 'bg-red-50 text-red-700', demo: 'bg-violet-50 text-violet-700' }
export const Badge = ({ children, tone }: { children: ReactNode; tone?: string }) => <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${TONES[tone ?? String(children)] ?? 'bg-slate-100 text-slate-700'}`}>{children}</span>
export const inputCls = 'min-w-0 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20'
export const Field = ({ label, error, children }: { label: string; error?: string; children: ReactNode }) => <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">{label}</span>{children}{error && <span role="alert" className="mt-1 block text-xs text-red-600">{error}</span>}</label>
export const StatCard = ({ label, value }: { label: string; value: ReactNode }) => <Card><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></Card>
export const PageTitle = ({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) => <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{title}</h1>{sub && <p className="mt-1 text-sm text-slate-600">{sub}</p>}</div>{action}</div>
export const DemoBanner = ({ text }: { text: string }) => <div className="mb-4 rounded-lg border border-violet-200 bg-violet-50 px-4 py-2 text-sm text-violet-800">{text}</div>
const keepFocus = (e: KeyboardEvent, root: HTMLDivElement | null) => {
  if (e.key !== 'Tab' || !root) return
  const nodes = root.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')
  if (!nodes.length) return
  const first = nodes[0], last = nodes[nodes.length - 1]
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
}
export function Confirm({ open, title, message, onConfirm, onCancel }: { open: boolean; title: string; message: string; onConfirm: () => void; onCancel: () => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelAction = useRef(onCancel); cancelAction.current = onCancel
  useEffect(() => { if (!open) return; const prior = document.activeElement as HTMLElement | null; cancelRef.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === 'Escape') cancelAction.current(); keepFocus(e, dialogRef.current) }; document.addEventListener('keydown', key); return () => { document.removeEventListener('keydown', key); prior?.focus() } }, [open])
  if (!open) return null
  return <div ref={dialogRef} className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={title}><Card className="w-full max-w-sm shadow-xl"><h2 className="text-lg font-semibold">{title}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{message}</p><div className="mt-5 flex justify-end gap-2"><Button ref={cancelRef} variant="outline" onClick={onCancel}>Cancel</Button><Button variant="danger" onClick={onConfirm}>Confirm</Button></div></Card></div>
}
export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeAction = useRef(onClose); closeAction.current = onClose
  useEffect(() => { if (!open) return; const prior = document.activeElement as HTMLElement | null; closeRef.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === 'Escape') closeAction.current(); keepFocus(e, dialogRef.current) }; document.addEventListener('keydown', key); return () => { document.removeEventListener('keydown', key); prior?.focus() } }, [open])
  if (!open) return null
  return <div ref={dialogRef} className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={title}><Card className="max-h-[90vh] w-full max-w-md overflow-y-auto shadow-xl"><div className="mb-4 flex justify-between"><h2 className="text-lg font-semibold">{title}</h2><button ref={closeRef} onClick={onClose} aria-label="Close" className="rounded-lg px-2 text-slate-500 hover:bg-slate-100">✕</button></div>{children}</Card></div>
}
