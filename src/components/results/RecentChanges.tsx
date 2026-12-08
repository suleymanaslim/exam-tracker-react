import type { groupQuestionChanges } from '../../lib/examAnalytics'
import type { InsightMetric, InsightRow } from '../../lib/examInsights'
import { fmt, shortDate, signed, unitLabel } from './format'

interface Props { groups: ReturnType<typeof groupQuestionChanges>; previous?: InsightRow; latest?: InsightRow; metric: InsightMetric; scale: number; onSelect: (id: string) => void }

export default function RecentChanges({ groups, previous, latest, metric, scale, onSelect }: Props) {
  if (!previous || !latest) return null
  const unit = unitLabel(metric), s = (v: number | null) => v == null ? null : Math.round(v * scale * 100) / 100
  const total = latest.value != null && previous.value != null ? Math.round((latest.value - previous.value) * 100) / 100 : null
  const lists = [
    { key: 'loss', title: 'Düşenler', rows: groups.decreases, empty: 'Düşen konu yok.' },
    { key: 'gain', title: 'Yükselenler', rows: groups.increases, empty: 'Yükselen konu yok.' },
  ] as const
  return <section className="ri-recent" aria-label="Son iki deneme">
    <header className="ri-section-head">
      <div><h3>Son iki deneme</h3><p>{previous.name} ({shortDate(previous.date)}) → {latest.name} ({shortDate(latest.date)})</p></div>
      <strong className={`ri-recent-total ${total == null || total === 0 ? '' : total > 0 ? 'is-up' : 'is-down'}`}>{signed(total)} <small>{unit}</small></strong>
    </header>
    <div className="ri-recent-grid">{lists.map(list => <div key={list.key} className={`ri-recent-list is-${list.key}`}>
      <h4>{list.title}<span>{list.rows.length}</span></h4>
      {list.rows.length === 0 ? <p className="ri-muted">{list.empty}</p> : list.rows.map(row => <button type="button" key={row.id} onClick={() => onSelect(row.id)}>
        <span>{row.name}</span>
        <small>{fmt(s(row.previousNet))} → {fmt(s(row.latestNet))}</small>
        <b>{signed(s(row.change))}</b>
      </button>)}
    </div>)}</div>
    {groups.unchanged.length > 0 && <p className="ri-muted ri-unchanged">Değişmeyen: {groups.unchanged.map(r => r.name).join(', ')}</p>}
  </section>
}
