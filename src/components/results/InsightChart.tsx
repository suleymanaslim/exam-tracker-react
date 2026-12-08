import { CartesianGrid, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ExamInsights } from '../../lib/examInsights'
import { SERIES_COLORS, fmt, shortDate, unitLabel } from './format'

interface Props { insights: ExamInsights; selected: string[]; onOpenResult: (id: string) => void }
interface Point { id: string; name: string; date: string; order: number; [key: string]: string | number | null }

const shortName = (value: string) => value.length > 14 ? `${value.slice(0, 13)}…` : value

export default function InsightChart({ insights, selected, onOpenResult }: Props) {
  const { rows, topics, metric, scale, summary } = insights
  const unit = unitLabel(metric)
  const picked = selected.map(id => topics.find(t => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t)
  const series = picked.length ? picked.map((t, i) => ({ key: t.id, name: t.name, color: SERIES_COLORS[i] }))
    : [{ key: 'total', name: metric === 'points' ? 'Toplam puan' : 'Toplam net', color: SERIES_COLORS[0] }]
  const data: Point[] = rows.map((row, i) => {
    const point: Point = { id: row.id, name: row.name, date: row.date, order: row.order, total: row.value }
    for (const t of picked) point[t.id] = t.cells[i]?.value ?? null
    return point
  })
  const values = data.flatMap(p => series.map(s => p[s.key])).filter((v): v is number => typeof v === 'number')
  const low = values.length ? Math.min(...values) : 0, high = values.length ? Math.max(...values) : 0
  // Totals get a readable floor; per-type series start at zero and end at the section's maximum.
  const ceiling = picked.length ? Math.max(...picked.map(t => t.questionCount * scale)) : summary.max
  const domain: [number, number] = picked.length
    ? [Math.min(0, Math.floor(low)), Math.max(ceiling || 0, Math.ceil(high))]
    : [Math.max(0, Math.floor((low - 10) / 10) * 10), Math.min(ceiling || Infinity, Math.ceil((high + 5) / 10) * 10)]
  // Round tick steps (1/2/5/10/20) so the axis reads cleanly.
  const span = Math.max(1, domain[1] - domain[0]), step = [1, 2, 5, 10, 20, 25, 50].find(v => span / v <= 6) || 100
  const ticks: number[] = []
  for (let v = Math.ceil(domain[0] / step) * step; v <= domain[1]; v += step) ticks.push(v)
  const showLabels = data.length <= 12 && series.length <= 2
  const average = !picked.length ? summary.average : null

  return <div className="ri-chart">
    <div className="ri-legend">
      {series.map(s => <span key={s.key}><i style={{ background: s.color }} />{s.name}</span>)}
      {average != null && <span><i className="is-dashed" />Ortalama {fmt(average)}</span>}
    </div>
    <div className="ri-chart-canvas">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 26, right: 40, left: -8, bottom: 6 }} onClick={event => {
          const index = event?.activeTooltipIndex
          if (index != null) { const point = data[Number(index)]; if (point) onOpenResult(point.id) }
        }}>
          <CartesianGrid vertical={false} stroke="#edf1f6" strokeDasharray="3 4" />
          <XAxis dataKey="id" padding={{ left: 28, right: 12 }} interval={data.length <= 10 ? 0 : 'preserveStartEnd'} axisLine={false} tickLine={false} height={42}
            tick={({ x, y, payload }) => {
              const point = data.find(p => p.id === payload.value)
              return <g transform={`translate(${x},${y})`}>
                <text dy={12} textAnchor="middle" fontSize={11.5} fontWeight={600} fill="#24354a">{point ? shortName(point.name) : ''}</text>
                <text dy={27} textAnchor="middle" fontSize={11} fill="#7b8aa0">{point ? shortDate(point.date) : ''}</text>
              </g>
            }} />
          <YAxis width={44} domain={domain} ticks={ticks} allowDecimals={false} tick={{ fontSize: 12, fill: '#62748b' }} tickFormatter={value => fmt(value)} axisLine={false} tickLine={false} />
          {average != null && <ReferenceLine y={average} stroke="#9baabd" strokeDasharray="5 5" />}
          <Tooltip cursor={{ stroke: '#c6d4e7', strokeDasharray: '3 4' }} content={({ active, payload }) => {
            const point = payload?.[0]?.payload as Point | undefined
            if (!active || !point) return null
            return <div className="ri-tooltip"><strong>{point.name}</strong><span>{shortDate(point.date)} · {point.order}. deneme</span>
              {series.map(s => <b key={s.key} style={{ color: s.color }}>{s.name}: {fmt(point[s.key] as number | null)} {unit}</b>)}
              <small>Detay için tıkla</small></div>
          }} />
          {series.map(s => <Line key={s.key} type="linear" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2.5} connectNulls={false} isAnimationActive={false}
            dot={{ r: 4, fill: '#fff', stroke: s.color, strokeWidth: 2 }} activeDot={{ r: 6, fill: s.color, stroke: '#fff', strokeWidth: 3, cursor: 'pointer' }}>
            {showLabels && <LabelList dataKey={s.key} position="top" offset={10} fontSize={12} fontWeight={600} fill={s.color} formatter={(value: unknown) => typeof value === 'number' ? fmt(value) : ''} />}
          </Line>)}
        </LineChart>
      </ResponsiveContainer>
    </div>
  </div>
}
