import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Bell, CalendarCheck, ChevronLeft, ChevronRight, CreditCard, Heart, LayoutDashboard, LogOut, Map, Menu, PackagePlus, Search, Shield, Sparkles, TrendingUp, User as UserIcon, Boxes, Inbox, Zap, X } from 'lucide-react'
import { useAuth } from '../context/Auth'
import { api } from '../lib/api'
import { Spinner } from './ui'

export function Protected({ children, need }: { children: JSX.Element; need?: 'owner' | 'borrower' | 'admin' }) {
  const { user, loading, isOwner, isBorrower, isAdmin } = useAuth()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" replace />
  if ((need === 'owner' && !isOwner) || (need === 'borrower' && !isBorrower) || (need === 'admin' && !isAdmin)) return <div className="py-20 text-center"><h1 className="text-xl font-semibold">Not authorised</h1><p className="text-slate-500">Your account type doesn't have access to this page.</p></div>
  return children
}
export default function Layout() {
  const { user, isOwner, isBorrower, isAdmin, logout } = useAuth()
  const nav = useNavigate(); const location = useLocation()
  const [open, setOpen] = useState(false); const [collapsed, setCollapsed] = useState(false); const [unread, setUnread] = useState(0)
  useEffect(() => setOpen(false), [location.pathname])
  useEffect(() => { if (!user) return setUnread(0); const poll = () => api.get<{ unread: number }>('/notifications/unread-count').then((d) => setUnread(d.unread)).catch(() => {}); poll(); const t = setInterval(poll, 30000); return () => clearInterval(t) }, [user])
  const groups = [
    { title: 'Discover', items: [['/explore','Explore',Search,true],['/map','Map',Map,true],['/recommendations','Recommendations',Sparkles,!!user]] },
    { title: 'Your space', items: [['/dashboard','Dashboard',LayoutDashboard,!!user],['/favourites','Favourites',Heart,!!user],['/bookings','My bookings',CalendarCheck,!!user && isBorrower],['/payments','Payments',CreditCard,!!user]] },
    { title: 'Sharing', items: [['/my-resources','My resources',Boxes,!!user && isOwner],['/owner/bookings','Booking requests',Inbox,!!user && isOwner],['/resources/new','Add resource',PackagePlus,!!user && isOwner],['/analytics','Demand analytics',TrendingUp,!!user]] },
    { title: 'Account', items: [['/notifications','Notifications',Bell,!!user],['/profile','Profile',UserIcon,!!user],['/admin','Admin',Shield,isAdmin]] },
  ] as const
  const sidebar = <div className="flex h-full flex-col"><div className="flex items-center justify-between px-4 py-5"><Link to="/" className="flex items-center gap-2 text-lg font-extrabold text-teal-800"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-teal-700 text-white"><Zap size={19} /></span>{!collapsed && 'ACREP'}</Link><button type="button" onClick={() => setCollapsed((x) => !x)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:block">{collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}</button><button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-lg p-1.5 md:hidden"><X size={20} /></button></div>
    <nav aria-label="Sidebar navigation" className="flex-1 space-y-5 overflow-y-auto px-3 pb-5">{groups.map((group) => { const visible = group.items.filter((item) => item[3]); return visible.length ? <div key={group.title}><p className={`mb-1 px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400 ${collapsed ? 'lg:sr-only' : ''}`}>{group.title}</p>{visible.map(([to,label,Icon]) => <NavLink key={to} to={to} end title={collapsed ? label : undefined} aria-label={label} className={({ isActive }) => `flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-teal-50 text-teal-900 ring-1 ring-teal-100' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}><Icon size={18} className="shrink-0" /><span className={collapsed ? 'lg:sr-only' : ''}>{label}</span>{to === '/notifications' && unread > 0 && <span className="ml-auto rounded-full bg-teal-700 px-1.5 text-xs text-white">{unread}</span>}</NavLink>)}</div> : null })}</nav>
    <div className="border-t border-slate-100 p-3">{user ? <button type="button" onClick={() => { logout(); nav('/') }} title="Log out" className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"><LogOut size={18} /><span className={collapsed ? 'lg:sr-only' : ''}>Log out</span></button> : <div className="flex gap-2"><Link to="/login" className="flex-1 rounded-xl border px-2 py-2 text-center text-sm">Log in</Link><Link to="/register" className="flex-1 rounded-xl bg-teal-700 px-2 py-2 text-center text-sm text-white">Sign up</Link></div>}</div>
  </div>
  return <div className="min-h-screen bg-slate-50 md:flex"><aside className={`${collapsed ? 'lg:w-20' : 'lg:w-64'} hidden w-64 shrink-0 border-r border-slate-200 bg-white transition-[width] md:block`}><div className="sticky top-0 h-screen">{sidebar}</div></aside>
    {open && <div className="fixed inset-0 z-[1100] bg-slate-950/40 md:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}
    {open && <aside className="fixed inset-y-0 left-0 z-[1200] w-72 max-w-[85vw] bg-white shadow-xl md:hidden">{sidebar}</aside>}
    <div className="min-w-0 flex-1"><header className="sticky top-0 z-[900] flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur md:px-8"><div className="flex items-center gap-3"><button type="button" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)} className="rounded-xl p-2 text-slate-700 hover:bg-slate-100 md:hidden"><Menu size={21} /></button><Link to="/" className="font-bold text-teal-800 md:hidden">ACREP</Link><span className="hidden text-sm font-medium text-slate-500 md:block">Community resource exchange</span></div><div className="flex items-center gap-2">{user ? <><Link to="/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} className="relative rounded-xl p-2 text-slate-600 hover:bg-slate-100"><Bell size={19} />{unread > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-teal-600" />}</Link><Link to="/profile" className="flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-slate-100"><span className="grid h-8 w-8 place-items-center rounded-full bg-teal-100 text-sm font-bold text-teal-800">{user.full_name.charAt(0).toUpperCase()}</span><span className="hidden max-w-32 truncate text-sm font-medium sm:block">{user.full_name}</span></Link></> : <Link to="/login" className="text-sm font-semibold text-teal-800">Log in</Link>}</div></header>
      <main id="main-content" className="mx-auto min-w-0 max-w-[1500px] p-4 pb-16 sm:p-6 lg:p-8"><Outlet /></main></div>
  </div>
}
