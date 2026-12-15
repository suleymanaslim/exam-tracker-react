import { useState } from 'react'
import { Flame, Orbit, Play, RotateCcw, Trophy } from 'lucide-react'
import './yorunge.css'
import type { DashboardModel } from './model'
import { duration, greeting, percent } from './model'
import { CommunityList, CountdownSelect, QuickStart, ReportButtons, Ring, VocabTools, QuestionMeter } from './parts'

const SIZE = 360, C = SIZE / 2
function point(r: number, deg: number) { const a = (deg - 90) * Math.PI / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)] }
function arc(r: number, from: number, to: number) {
  if (to - from >= 359.99) to = from + 359.99
  const [x1, y1] = point(r, from), [x2, y2] = point(r, to)
  return `M ${x1} ${y1} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`
}

export default function YorungeDesign({ model: m }: { model: DashboardModel }) {
  const [quick, setQuick] = useState(false)
  const [focus, setFocus] = useState<string | null>(null)
  const total = m.tasks.reduce((s, t) => s + Math.max(t.minutes, 1), 0)
  const gap = m.tasks.length > 1 ? 3 : 0
  let cursor = 0
  const segments = m.tasks.map(t => {
    const span = Math.max(t.minutes, 1) / total * 360
    const from = cursor + gap / 2, to = cursor + span - gap / 2
    cursor += span
    return { t, from, to, done: from + (to - from) * Math.min(1, t.minutes ? t.studied / t.minutes : 0) }
  })
  const left = Math.max(0, m.today.planned - m.today.studied)
  const weekPct = m.week.percent === null ? 0 : Math.min(100, m.week.percent)
  const maxPlan = Math.max(60, ...m.days.map(d => Math.max(d.planned, d.studied)))
  const next = m.nextTask
  return <div className="dd dd-yorunge">
    <header className="yr-head">
      <div><p>{m.dateLabel}</p><h1>{greeting()}, {m.name}</h1></div>
      <div className="yr-head-stats"><span><Flame size={15} /> {m.streak} gün</span><span><Orbit size={15} /> hafta %{m.week.percent ?? 0}</span></div>
    </header>

    <section className="yr-stage">
      <div className="yr-dial-wrap">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="yr-dial" role="img" aria-label={`Bugün ${duration(m.today.studied)} çalışıldı, ${duration(m.today.planned)} hedef`}>
          <circle cx={C} cy={C} r={168} className="yr-orbit" />
          <circle cx={C} cy={C} r={124} className="yr-orbit yr-orbit-dash" />
          {segments.length === 0 && <circle cx={C} cy={C} r={146} className="yr-empty-ring" />}
          {segments.map(({ t, from, to, done }) => <g key={t.id} className={`yr-seg${focus && focus !== t.id ? ' is-dim' : ''}${t.done ? ' is-done' : ''}`} style={{ ['--c' as string]: t.color }} onMouseEnter={() => setFocus(t.id)} onMouseLeave={() => setFocus(null)}>
            <path d={arc(146, from, to)} className="yr-seg-track" />
            {done > from + .5 && <path d={arc(146, from, done)} className="yr-seg-fill" />}
          </g>)}
          <path d={arc(124, 0, Math.max(.5, weekPct * 3.6))} className="yr-week-arc" />
          {(() => { const [x, y] = point(124, weekPct * 3.6); return <circle cx={x} cy={y} r={6} className="yr-moon" /> })()}
        </svg>
        <div className="yr-core">
          <span className="yr-core-label">{m.today.planned ? (left ? 'bugün kalan' : 'hedef tamam') : 'bugün'}</span>
          <strong>{m.today.planned ? (left ? duration(left) : '✓') : duration(m.today.studied)}</strong>
          <span className="yr-core-sub">{duration(m.today.studied)} / {m.today.planned ? duration(m.today.planned) : 'plan yok'}</span>
          {next ? <button type="button" className="yr-go" disabled={next.disabled} onClick={next.start}><Play size={14} fill="currentColor" /> {next.title}</button> : <button type="button" className="yr-go is-ghost" onClick={m.openPlan}>Planı aç</button>}
        </div>
      </div>

      <div className="yr-legend">
        <p className="yr-legend-title">Bugünün yörüngesi <span>{m.tasks.filter(t => t.done).length}/{m.tasks.length}</span></p>
        <ul>{m.tasks.map(t => <li key={t.id} className={`${t.done ? 'is-done' : ''}${focus === t.id ? ' is-focus' : ''}`} style={{ ['--c' as string]: t.color }} onMouseEnter={() => setFocus(t.id)} onMouseLeave={() => setFocus(null)}>
          <button type="button" disabled={t.disabled} onClick={t.start} onFocus={() => setFocus(t.id)} onBlur={() => setFocus(null)}>
            <i /><span className="dd-copy"><strong>{t.title}</strong><span>{t.subtitle}</span></span><span className="yr-legend-time">{t.studied ? `${duration(t.studied)} / ` : ''}{duration(t.minutes)}</span><Play size={13} />
          </button>
        </li>)}</ul>
        {m.tasks.length === 0 && <p className="dd-empty">Bugün plan yok; yörünge boş. Plansız bir oturumla başlayabilirsin.</p>}
        <p className="yr-legend-note">Dış halka: bugünün görevleri, dolu kısım çalışılan süre. İç halka: haftalık hedef.</p>
        <QuickStart model={m} open={quick} onToggle={() => setQuick(v => !v)} />
      </div>
    </section>

    <section className="yr-planets" aria-label="Haftanın günleri">
      {m.days.map(d => { const size = 34 + 38 * Math.sqrt(Math.max(d.planned, d.studied) / maxPlan); return <div key={d.label} className={d.isToday ? 'is-today' : ''}>
        <Ring value={d.planned ? percent(d.studied, d.planned) : d.studied ? 100 : 0} size={size} stroke={5} color="#5b5bd6" track="rgba(91,91,214,.14)" label={`${d.label}: ${duration(d.studied)} / ${duration(d.planned)}`} />
        <b>{d.label}</b><small>{d.studied ? duration(d.studied) : '—'}</small>
      </div> })}
      {m.week.remaining > 0 && <p className="yr-pace">Haftalık hedef için günde <b>{duration(m.week.pace)}</b></p>}
    </section>

    <div className="yr-grid">
      <section className="yr-card yr-target">
        <p className="yr-card-title">Hedef gezegen</p>
        <div className="yr-target-body">
          <div className="yr-planet"><span className="yr-sat" /></div>
          <div><strong>{m.countdown.days === null ? '—' : Math.abs(m.countdown.days)}</strong><span>{m.countdown.days === null ? 'tarih yok' : m.countdown.days < 0 ? 'gün geçti' : 'gün kaldı'}</span></div>
        </div>
        <CountdownSelect model={m} />
        {m.countdown.dateLabel && <small className="dd-muted">{m.countdown.dateLabel}</small>}
      </section>
      <section className="yr-card yr-q"><p className="yr-card-title">Soru hedefi</p><div className="yr-q-body"><Ring value={m.questions.progress ?? 0} size={86} stroke={9} color="#e0719b" track="rgba(224,113,155,.15)"><b>%{m.questions.progress ?? 0}</b></Ring><QuestionMeter model={m} compact /></div><button type="button" className="dd-link" onClick={m.openQuestions}>Soru planı</button></section>
      <section className="yr-card yr-subjects"><div className="yr-card-row"><p className="yr-card-title">Ders yörüngeleri</p><ReportButtons model={m} /></div>
        {m.subjects.length === 0 ? <p className="dd-empty">Bu hafta kayıt yok.</p> : <ul>{m.subjects.map(s => <li key={s.id}><span>{s.name}</span><div className="yr-track"><i style={{ left: `${percent(s.mins, m.subjects[0].mins)}%`, background: s.color }} /><b style={{ width: `${percent(s.mins, m.subjects[0].mins)}%`, background: s.color }} /></div><em>{duration(s.mins)}</em></li>)}</ul>}
        <div className="yr-exams">{m.examTime.map(e => <span key={e.id}><e.icon size={13} /> {e.name} · {duration(e.mins)}</span>)}</div>
      </section>
    </div>

    <div className={`yr-grid yr-grid-2${m.community.visible ? '' : ' is-single'}`}>
      {m.community.visible && <section className="yr-card"><p className="yr-card-title"><Trophy size={14} /> Birlikte ilerliyoruz</p><CommunityList model={m} /></section>}
      <section className="yr-card"><p className="yr-card-title"><RotateCcw size={14} /> Dünün izi</p>{m.review.length === 0 ? <p className="dd-empty">Dün kayıt yok.</p> : <div className="yr-review">{m.review.map(r => <button type="button" key={r.key} disabled={m.busy} onClick={r.start}><span className="dd-copy"><strong>{r.title}</strong><span>{r.subtitle}</span></span><b>{duration(r.mins)}</b><Play size={13} /></button>)}</div>}</section>
    </div>
    <VocabTools model={m} />
  </div>
}
