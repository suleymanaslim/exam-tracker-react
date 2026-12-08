import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import type { InsightMetric, InsightSummary as Summary, InsightWindow } from '../../lib/examInsights'
import { fmt, signed, unitLabel } from './format'

const WINDOWS: InsightWindow[] = [3, 5, 10, 'all']

interface Props { summary: Summary; metric: InsightMetric; window: InsightWindow; onWindow: (value: InsightWindow) => void; latestName?: string; scale: number }

function Trend({ value, threshold }: { value: number | null; threshold: number }) {
  if (value == null) return <span className="ri-trend is-flat">—</span>
  const Icon = value > threshold ? ArrowUpRight : value < -threshold ? ArrowDownRight : ArrowRight
  const kind = value > threshold ? 'is-up' : value < -threshold ? 'is-down' : 'is-flat'
  return <span className={`ri-trend ${kind}`}><Icon aria-hidden="true" />{value > threshold ? 'Yükseliyor' : value < -threshold ? 'Düşüyor' : 'Yatay'}</span>
}

export default function InsightSummary({ summary, metric, window, onWindow, latestName, scale }: Props) {
  const unit = unitLabel(metric)
  const changeKind = summary.change == null || summary.change === 0 ? '' : summary.change > 0 ? 'is-up' : 'is-down'
  return <section className="ri-summary" aria-label="Özet">
    <header className="ri-summary-head">
      <div><h3>Özet</h3><p>{summary.count} / {summary.available} deneme gösteriliyor</p></div>
      <div className="ri-segment" role="group" aria-label="Deneme sayısı">
        {WINDOWS.map(value => <button key={value} type="button" aria-pressed={window === value} onClick={() => onWindow(value)}>{value === 'all' ? 'Tümü' : `Son ${value}`}</button>)}
      </div>
    </header>
    <div className="ri-summary-grid">
      <div className="ri-stat is-primary">
        <span>Son deneme</span>
        <strong>{fmt(summary.latest)}<small>{unit}</small></strong>
        <p><b className={changeKind}>{signed(summary.change)}</b> öncekine göre{latestName ? ` · ${latestName}` : ''}</p>
      </div>
      <div className="ri-stat"><span>Ortalama</span><strong>{fmt(summary.average)}<small>{unit}</small></strong><p>Son {summary.count} deneme</p></div>
      <div className="ri-stat"><span>En iyi</span><strong>{fmt(summary.best?.value)}<small>{unit}</small></strong><p title={summary.best?.name}>{summary.best?.name || '—'}</p></div>
      <div className="ri-stat"><span>En düşük</span><strong>{fmt(summary.worst?.value)}<small>{unit}</small></strong><p title={summary.worst?.name}>{summary.worst?.name || '—'}</p></div>
      <div className="ri-stat"><span>Gidişat</span><Trend value={summary.trend} threshold={0.5 * scale} /><p>{summary.trend == null ? 'En az 2 deneme gerekli' : `Deneme başına ${signed(summary.trend)} ${unit}`}</p></div>
    </div>
  </section>
}
