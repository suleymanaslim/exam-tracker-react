import { ChartLine, CircleCheck, Compass, Target, TriangleExclamationPoint } from 'lucide-react'
import type { InsightFeedback as Feedback } from '../../lib/examInsights'

const ICONS = { focus: Target, watch: TriangleExclamationPoint, good: CircleCheck, info: Compass }
const ORDER = { focus: 0, watch: 1, info: 2, good: 3 }

interface Props { items: Feedback[]; count: number; onShowTopic: (id: string) => void }

export default function InsightFeedback({ items, count, onShowTopic }: Props) {
  const sorted = [...items].sort((a, b) => ORDER[a.tone] - ORDER[b.tone])
  return <section className="ri-feedback" aria-label="Geri bildirim">
    <header className="ri-section-head"><div><h3>Geri bildirim</h3><p>Son {count} denemene göre nereye odaklanman gerektiği</p></div></header>
    {sorted.length === 0 ? <p className="ri-muted">Geri bildirim için soru türü bazında sonuç gerekiyor.</p> :
      <div className="ri-feedback-grid">{sorted.map(item => {
        const Icon = ICONS[item.tone]
        return <article key={item.id} className={`ri-feedback-card is-${item.tone}`}>
          <div className="ri-feedback-title"><Icon aria-hidden="true" /><h4>{item.title}</h4></div>
          <p>{item.text}</p>
          {item.action && <div className="ri-feedback-action"><b>Ne yapmalı?</b><span>{item.action}</span></div>}
          {item.topicId && <button type="button" className="ri-link" onClick={() => onShowTopic(item.topicId!)}><ChartLine aria-hidden="true" />Grafikte göster</button>}
        </article>
      })}</div>}
  </section>
}
