import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../lib/api'
import { useAsync } from '../lib/hooks'
import { Card, DemoBanner, ErrorState, PageTitle, Spinner } from '../components/ui'
interface D { byCategory: { name: string; bookings: number }[]; byMonth: { ym: string; bookings: number }[]; byWeekday: { dow: number; bookings: number }[]; byHour: { hr: number; bookings: number }[]
  utilization: { id: number; name: string; bookings: number; booked_hours: number }[]; forecast: { sufficient: boolean; reason?: string; method?: string; history?: number[]; forecast?: number[]; backtestMae?: number }; includesDemoData: boolean; timezoneNote: string;
  insights: { historical_bookings: number; top_category: { name: string; bookings: number } | null; peak_hour_utc: { hour: number; bookings: number } | null; trend: { from: string; to: string; change_percent: number } | null } }
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const Chart = ({ title, children, empty }: { title: string; children: React.ReactElement; empty?: boolean }) => <Card><h2 className="mb-3 font-semibold">{title}</h2>{empty ? <p className="py-20 text-center text-sm text-slate-500">No booking history for this chart yet.</p> : <div className="h-56"><ResponsiveContainer>{children}</ResponsiveContainer></div>}</Card>
export default function Analytics() {
  const { data, loading, error, reload } = useAsync(() => api.get<D>('/analytics/demand'), [])
  if (loading) return <Spinner />; if (error || !data) return <ErrorState text={error ?? 'Error'} retry={reload} />
  const f = data.forecast, hist = f.history ?? []
  const series = f.sufficient ? [...hist.map((v, i) => ({ w: `-${hist.length - i}w`, actual: v })), ...(f.forecast ?? []).map((v, i) => ({ w: `+${i + 1}w`, forecast: v }))] : []
  return (
    <div><PageTitle title="Demand analytics" sub="Observed booking patterns and a statistical baseline forecast" />
      {data.includesDemoData && <DemoBanner text="These figures include seeded demo data. Treat them as a demonstration, not real market history." />}
      <Card className="mb-4"><h2 className="font-semibold">Historical demand insights</h2><p className="mt-1 text-xs text-slate-600">Observed bookings only. Hours are UTC; these are not predictions.</p><div className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4"><p><strong>{data.insights.historical_bookings}</strong><br />bookings in the stored history</p><p><strong>{data.insights.top_category?.name ?? 'No data'}</strong><br />most booked category{data.insights.top_category && ` (${data.insights.top_category.bookings})`}</p><p><strong>{data.insights.peak_hour_utc ? `${String(data.insights.peak_hour_utc.hour).padStart(2, '0')}:00 UTC` : 'No data'}</strong><br />peak start hour</p><p><strong>{data.insights.trend ? `${data.insights.trend.change_percent > 0 ? '+' : ''}${data.insights.trend.change_percent}%` : 'Insufficient data'}</strong><br />change between latest recorded months</p></div></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Chart title="Bookings by category" empty={!data.byCategory.some((c) => c.bookings)}><BarChart data={data.byCategory}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" fontSize={11} interval={0} angle={-15} textAnchor="end" height={55} /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar name="Bookings" dataKey="bookings" fill="#0f766e" /></BarChart></Chart>
        <Chart title="Bookings per month (last 12)" empty={!data.byMonth.length}><LineChart data={data.byMonth}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="ym" fontSize={11} /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Line name="Bookings" dataKey="bookings" stroke="#0f766e" strokeWidth={2} /></LineChart></Chart>
        <Chart title="By weekday (UTC)" empty={!data.byWeekday.length}><BarChart data={data.byWeekday.map((d) => ({ day: DAYS[d.dow - 1], bookings: d.bookings }))}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="day" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar name="Bookings" dataKey="bookings" fill="#14b8a6" /></BarChart></Chart>
        <Chart title="By start hour (UTC)" empty={!data.byHour.length}><BarChart data={data.byHour}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="hr" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar name="Bookings" dataKey="bookings" fill="#14b8a6" /></BarChart></Chart>
      </div>
      <Card className="mt-4"><h2 className="mb-2 font-semibold">Weekly demand forecast · statistical baseline</h2>
        {f.sufficient ? <><p className="mb-2 text-xs text-slate-500">Method: {f.method}. Backtest mean absolute error: {f.backtestMae} bookings/week. A baseline, not a prediction guarantee.</p>
          <div className="h-56"><ResponsiveContainer><LineChart data={series}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="w" fontSize={11} /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Line name="Observed" dataKey="actual" stroke="#0f766e" connectNulls /><Line name="Baseline forecast" dataKey="forecast" stroke="#7c3aed" strokeDasharray="5 5" /></LineChart></ResponsiveContainer></div></>
          : <p className="text-sm text-slate-600">Insufficient data for a forecast. {f.reason}</p>}</Card>
      <Card className="mt-4"><h2 className="mb-2 text-sm font-semibold">Your resources — last 30 days</h2>
        {!data.utilization.length ? <p className="text-sm text-slate-500">You have no listings.</p> : <table className="w-full text-sm"><thead className="text-left text-slate-500"><tr><th>Resource</th><th>Bookings</th><th>Booked hours</th></tr></thead><tbody>{data.utilization.map((u) => <tr key={u.id} className="border-t"><td className="py-1.5">{u.name}</td><td>{u.bookings}</td><td>{Number(u.booked_hours).toFixed(1)}</td></tr>)}</tbody></table>}</Card>
    </div>)
}
