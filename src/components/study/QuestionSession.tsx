import { useEffect, useState } from 'react'
import { BookOpenCheck, Check, Minus, X } from 'lucide-react'
import { readTally, tallyKey, type Tally } from '../../lib/questionTally'

interface HeaderProps { note: string | null; solved: number | null; target: number | null; period: string | null; session: number }
/** Eyebrow, topic note and target progress shown above the clock in question mode. */
export function QuestionSessionHeader({ note, solved, target, period, session }: HeaderProps) {
  const done = solved ?? 0
  const total = done + session
  const percent = (n: number) => target ? Math.min(100, n / target * 100) : 0
  return <div className="qs-header">
    <span className="qs-eyebrow"><BookOpenCheck size={14} aria-hidden="true" /> Soru çözümü{period === 'week' ? ' · Haftalık hedef' : ''}</span>
    {note && <span className="qs-note">{note}</span>}
    {target ? <div className="qs-goal">
      <div className="qs-goal-bar" role="progressbar" aria-label="Hedef ilerlemesi" aria-valuemin={0} aria-valuemax={target} aria-valuenow={total}>
        <i style={{ width: `${percent(done)}%` }} />
        <i className="is-session" style={{ width: `${Math.max(0, percent(total) - percent(done))}%` }} />
      </div>
      <p><strong>{total}</strong> / {target} soru{total >= target ? <b className="qs-goal-done"> · Hedef tamam</b> : <> · {target - total} kaldı</>}{session > 0 && <span> · bu oturum +{session}</span>}</p>
    </div> : <p className="qs-free">Ek soru çözümü · bitince sayıyı girersin</p>}
  </div>
}

interface TallyProps { sessionId: string; disabled?: boolean; onChange: (tally: Tally) => void }
/** Tap as you go; the counts prefill the "Kaç soru çözdün?" dialog. */
export function QuestionTally({ sessionId, disabled, onChange }: TallyProps) {
  const [tally, setTally] = useState<Tally>(() => readTally(sessionId))
  const [bump, setBump] = useState<keyof Tally | null>(null)
  useEffect(() => { onChange(tally) }, [tally, onChange])
  const change = (field: keyof Tally, delta: number) => {
    setTally(current => {
      const next = { ...current, [field]: Math.max(0, current[field] + delta) }
      try { sessionStorage.setItem(tallyKey(sessionId), JSON.stringify(next)) } catch { /* Count still works for this page. */ }
      return next
    })
    if (delta > 0) { setBump(null); requestAnimationFrame(() => setBump(field)) }
  }
  const total = tally.correct + tally.wrong
  const accuracy = total ? Math.round(tally.correct / total * 100) : null
  return <div className="qs-tally" role="group" aria-label="Soru sayacı">
    <div className="qs-tally-buttons">
      {(['correct', 'wrong'] as const).map(field => <div key={field} className={`qs-tally-item is-${field}`}>
        <button type="button" className={`qs-tally-add ${bump === field ? 'is-bump' : ''}`} disabled={disabled} onClick={() => change(field, 1)} aria-label={`${field === 'correct' ? 'Doğru' : 'Yanlış'} +1`}>
          {field === 'correct' ? <Check size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
          <span>{field === 'correct' ? 'Doğru' : 'Yanlış'}</span>
          <strong>{tally[field]}</strong>
        </button>
        <button type="button" className="qs-tally-undo" disabled={disabled || tally[field] === 0} onClick={() => change(field, -1)} aria-label={`${field === 'correct' ? 'Doğru' : 'Yanlış'} sayısını bir azalt`}><Minus size={14} /></button>
      </div>)}
    </div>
    <p className="qs-tally-summary" aria-live="polite">{total ? <>Bu oturum <strong>{total}</strong> soru{accuracy != null && <> · %{accuracy} isabet</>}</> : 'İstersen çözdükçe işaretle; bitirirken sayılar hazır gelir.'}</p>
  </div>
}
