import type { TopicInsight } from '../../lib/examInsights'
import { SERIES_COLORS, accuracyStep, pct } from './format'

interface Props { topics: TopicInsight[]; selected: string[]; onChange: (ids: string[]) => void }
export const MAX_SERIES = 4

export default function TypePicker({ topics, selected, onChange }: Props) {
  const toggle = (id: string) => {
    if (selected.includes(id)) return onChange(selected.filter(item => item !== id))
    onChange([...selected, id].slice(-MAX_SERIES))
  }
  return <div className="ri-picker">
    <div className="ri-chips" role="group" aria-label="Soru türü seç">
      <button type="button" className="ri-chip is-total" aria-pressed={selected.length === 0} onClick={() => onChange([])}>Toplam</button>
      {topics.map(topic => {
        const index = selected.indexOf(topic.id), step = accuracyStep(topic.accuracy)
        return <button key={topic.id} type="button" className={`ri-chip is-${topic.status}`} aria-pressed={index >= 0} onClick={() => toggle(topic.id)}
          style={index >= 0 ? { borderColor: SERIES_COLORS[index], boxShadow: `inset 0 0 0 1px ${SERIES_COLORS[index]}` } : undefined}>
          {index >= 0 && <i style={{ background: SERIES_COLORS[index] }} aria-hidden="true" />}
          <span>{topic.name}</span>
          <b style={step ? { background: step.bg, color: step.fg } : undefined}>{pct(topic.accuracy)}</b>
        </button>
      })}
    </div>
    <p className="ri-hint">Karşılaştırmak için en fazla {MAX_SERIES} soru türü seçebilirsin.</p>
  </div>
}
