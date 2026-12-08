import { useState } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import type { ExamInsights, TopicInsight } from '../../lib/examInsights'
import { ACCURACY_STEPS, STATUS_LABEL, accuracyStep, fmt, pct, shortDate, unitLabel } from './format'

interface Props { insights: ExamInsights; selected: string[]; onSelect: (id: string) => void }

function TrendCell({ topic }: { topic: TopicInsight }) {
  if (topic.trend == null) return <span className="ri-muted">—</span>
  const pts = Math.round(topic.trend * 100)
  const Icon = pts >= 5 ? ArrowUpRight : pts <= -5 ? ArrowDownRight : ArrowRight
  return <span className={`ri-trend ${pts >= 5 ? 'is-up' : pts <= -5 ? 'is-down' : 'is-flat'}`} title="Son denemelerin başarısı, öncekilere göre"><Icon aria-hidden="true" />{pts > 0 ? '+' : ''}{pts}</span>
}

export default function TopicHeatmap({ insights, selected, onSelect }: Props) {
  const [sort, setSort] = useState<'order' | 'priority'>('priority')
  const { rows, topics, showBlanks, metric } = insights
  const list = sort === 'priority' ? [...topics].sort((a, b) => b.priority - a.priority) : topics
  return <section className="ri-heatmap" aria-label="Konu ve deneme haritası">
    <header className="ri-section-head">
      <div><h3>Konu × deneme haritası</h3><p>Hücreler o denemedeki doğru / soru sayısı. Bir satıra tıkla, grafik o konuya geçsin.</p></div>
      <div className="ri-segment" role="group" aria-label="Sıralama">
        <button type="button" aria-pressed={sort === 'priority'} onClick={() => setSort('priority')}>Önceliğe göre</button>
        <button type="button" aria-pressed={sort === 'order'} onClick={() => setSort('order')}>Sınav sırası</button>
      </div>
    </header>
    <div className="ri-heatmap-scroll" tabIndex={0}>
      <table>
        <thead><tr>
          <th scope="col" className="ri-sticky">Konu</th>
          {rows.map(row => <th key={row.id} scope="col" title={`${row.name} · ${shortDate(row.date)}`}><span>{row.name}</span><small>{shortDate(row.date)}</small></th>)}
          <th scope="col">Başarı</th><th scope="col">Gidiş</th><th scope="col" title={`Deneme başına kaybedilen ${unitLabel(metric)}`}>Kayıp</th>
          {showBlanks && <th scope="col" title="Deneme başına boş">Boş</th>}
        </tr></thead>
        <tbody>{list.map(topic => {
          const step = accuracyStep(topic.accuracy)
          return <tr key={topic.id} className={selected.includes(topic.id) ? 'is-selected' : ''} onClick={() => onSelect(topic.id)}>
            <th scope="row" className="ri-sticky">
              <button type="button" onClick={event => { event.stopPropagation(); onSelect(topic.id) }}>{topic.name}</button>
              <span className={`ri-badge is-${topic.status}`}>{STATUS_LABEL[topic.status]}</span>
            </th>
            {topic.cells.map((cell, i) => {
              const s = accuracyStep(cell?.accuracy)
              return <td key={rows[i].id} className="ri-cell" style={s ? { background: s.bg, color: s.fg } : undefined}
                title={cell ? `${rows[i].name}: ${cell.correct} doğru · ${cell.incorrect} yanlış${showBlanks && cell.blank ? ` · ${cell.blank} boş` : ''} (${pct(cell.accuracy)})` : 'Kayıt yok'}>
                {cell ? <><b>{cell.correct}</b><small>/{cell.total}</small></> : '—'}
              </td>
            })}
            <td className="ri-cell is-summary" style={step ? { background: step.bg, color: step.fg } : undefined}><b>{pct(topic.accuracy)}</b></td>
            <td><TrendCell topic={topic} /></td>
            <td className="ri-num">{fmt(topic.avgLostValue, 1)}</td>
            {showBlanks && <td className="ri-num">{fmt(topic.avgBlank, 1)}</td>}
          </tr>
        })}</tbody>
      </table>
    </div>
    <div className="ri-scale" aria-label="Renk ölçeği">{[...ACCURACY_STEPS].reverse().map(step => <span key={step.label}><i style={{ background: step.bg }} />{step.label}</span>)}</div>
  </section>
}
