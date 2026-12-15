import { useState } from 'react'
import { ArrowUpRight, BookOpenCheck, Check, Flame, Hourglass, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react'
import './bento.css'
import type { DashboardModel } from './model'
import { duration, greeting, percent, shortDuration } from './model'
import { CommunityList, CountdownSelect, QuickStart, ReportButtons, Ring, VocabTools, QuestionMeter } from './parts'

/** Splits weighted items into rows with similar totals, so the flex "treemap" stays balanced. */
function treemapRows<T extends { mins: number }>(items: T[]) {
  if (items.length <= 2) return [items]
  const total = items.reduce((s, i) => s + i.mins, 0)
  const rows: T[][] = [[], []]
  let first = 0
  for (const item of items) { if (first < total / 2 && rows[1].length === 0) { rows[0].push(item); first += item.mins } else rows[1].push(item) }
  return rows.filter(r => r.length)
}

export default function BentoDesign({ model: m }: { model: DashboardModel }) {
  const [quick, setQuick] = useState(false)
  const todayPct = m.today.planned > 0 ? percent(m.today.studied, m.today.planned) : null
  const maxDay = Math.max(60, ...m.days.flatMap(d => [d.planned, d.studied]))
  const rows = treemapRows(m.subjects)
  const done = m.tasks.filter(t => t.done).length
  return <div className="dd dd-bento">
    <section className="bt-tile bt-today">
      <div className="bt-today-top">
        <div><p className="bt-kicker">{m.dateLabel}</p><h1>{greeting()}, <span>{m.name}</span></h1></div>
        <div className="bt-big"><strong>{todayPct === null ? '—' : `%${todayPct}`}</strong><span>bugünkü hedef</span></div>
      </div>
      <div className="bt-progress"><i style={{ width: `${todayPct ?? 0}%` }} /></div>
      <div className="bt-today-stats"><span><b>{duration(m.today.studied)}</b> çalışıldı</span><span><b>{m.today.planned ? duration(m.today.planned) : '—'}</b> hedef</span><span><b>{done}/{m.tasks.length}</b> görev bitti</span></div>
      <ul className="bt-tasks">{m.tasks.map(t => <li key={t.id} className={t.done ? 'is-done' : ''} style={{ ['--c' as string]: t.color }}>
        <button type="button" disabled={t.disabled} onClick={t.start}>
          <span className="bt-task-dot">{t.done ? <Check size={13} /> : <Play size={12} fill="currentColor" />}</span>
          <span className="dd-copy"><strong>{t.title}</strong><span>{t.subtitle}</span></span>
          <span className="bt-task-time">{t.kind}<b>{duration(t.minutes)}</b></span>
        </button>
      </li>)}</ul>
      {m.tasks.length === 0 && <div className="bt-empty"><Sparkles size={20} /><p>Bugün için plan yok. <button type="button" className="dd-link" onClick={m.openPlan}>Planına git</button></p></div>}
      <QuickStart model={m} open={quick} onToggle={() => setQuick(v => !v)} />
    </section>

    <section className="bt-tile bt-count">
      <p className="bt-kicker"><Hourglass size={14} /> Geri sayım</p>
      <strong className="bt-count-num">{m.countdown.days === null ? '?' : Math.abs(m.countdown.days)}</strong>
      <span>{m.countdown.days === null ? 'tarih belirlenmemiş' : m.countdown.days < 0 ? 'gün geçti' : 'gün kaldı'}</span>
      <CountdownSelect model={m} />
      {m.countdown.dateLabel && <small>{m.countdown.dateLabel}</small>}
    </section>

    <section className="bt-tile bt-streak">
      <p className="bt-kicker"><Flame size={14} /> Seri</p>
      <strong>{m.streak}<small> gün</small></strong>
      <p className="bt-streak-note">{m.today.studied > 0 ? `Bugün kayıtta. Yarın ${m.streak + 1}. gün!` : 'Seriyi korumak için bugün bir oturum yeter.'}</p>
      <div className="bt-streak-days">{m.days.map((d, i) => <span key={d.label} className={`${d.studied > 0 ? 'is-on' : ''}${d.isToday ? ' is-today' : ''}${i > m.todayIdx ? ' is-future' : ''}`} title={d.label}>{d.label.slice(0, 1)}</span>)}</div>
    </section>

    <section className="bt-tile bt-week">
      <div className="bt-tile-head"><p className="bt-kicker">Bu hafta</p><span className="bt-pill">{m.week.percent === null ? 'Plan yok' : `%${m.week.percent}`}</span></div>
      <div className="bt-week-sum"><strong>{duration(m.week.studied)}</strong><span>/ {duration(m.week.planned)}</span></div>
      <div className="bt-week-bars">{m.days.map(d => <div key={d.label} className={d.isToday ? 'is-today' : ''}>
        <span className="bt-week-col"><i className="is-plan" style={{ height: `${d.planned / maxDay * 100}%` }} /><i style={{ height: `${d.studied / maxDay * 100}%` }} /></span>
        <small>{d.label}</small><em>{d.studied ? shortDuration(d.studied) : ''}</em>
      </div>)}</div>
      {m.week.remaining > 0 && <p className="bt-note">Hedefe yetişmek için günde <b>{duration(m.week.pace)}</b></p>}
    </section>

    <section className="bt-tile bt-questions">
      <div className="bt-tile-head"><p className="bt-kicker"><BookOpenCheck size={14} /> Soru hedefi</p><button type="button" aria-label="Soru planını aç" className="bt-corner" onClick={m.openQuestions}><ArrowUpRight size={16} /></button></div>
      <div className="bt-q-body"><Ring value={m.questions.progress ?? 0} size={96} stroke={11} color="#0f7b5f" track="rgba(15,123,95,.15)"><b>%{m.questions.progress ?? 0}</b></Ring><QuestionMeter model={m} compact /></div>
    </section>

    <section className="bt-tile bt-map">
      <div className="bt-tile-head"><p className="bt-kicker">Ders haritası · bu hafta</p><ReportButtons model={m} /></div>
      {m.subjects.length === 0 ? <p className="dd-empty">İlk çalışmandan sonra haritan burada oluşur.</p> : <div className="bt-treemap">{rows.map((row, r) => <div key={r} style={{ flex: row.reduce((s, i) => s + i.mins, 0) }}>{row.map(s => <span key={s.id} style={{ flex: s.mins, background: s.color }} title={`${s.name}: ${duration(s.mins)}`}><b>{s.name}</b><small>{duration(s.mins)}</small></span>)}</div>)}</div>}
      <div className="bt-exams">{m.examTime.map(e => <span key={e.id} style={{ ['--c' as string]: e.color }}><e.icon size={14} />{e.name}<b>{duration(e.mins)}</b></span>)}</div>
    </section>

    <section className="bt-tile bt-review">
      <p className="bt-kicker"><RotateCcw size={14} /> Dünü hatırla</p>
      {m.review.length === 0 ? <p className="dd-empty">Dün için kayıt yok.</p> : <div>{m.review.slice(0, 4).map(r => <button type="button" key={r.key} disabled={m.busy} onClick={r.start}><span className="dd-copy"><strong>{r.title}</strong><span>{r.subtitle}</span></span><b>{duration(r.mins)}</b></button>)}</div>}
    </section>

    {m.community.visible && <section className="bt-tile bt-community">
      <div className="bt-tile-head"><p className="bt-kicker"><Trophy size={14} /> Birlikte ilerliyoruz</p></div>
      <div className="bt-community-body">{m.community.entries.length > 0 ? <div className="bt-podium">{[1, 0, 2].map(i => m.community.entries[i] && <div key={i} className={`bt-step bt-step-${i + 1}`}><span>{m.community.entries[i].name.slice(0, 1).toUpperCase()}</span><b>{m.community.entries[i].name}</b><small>{duration(m.community.entries[i].total)}</small><i>{i + 1}</i></div>)}</div> : <span />}
        <div><CommunityList model={m} /></div></div>
    </section>}
    <div className="bt-vocab"><VocabTools model={m} /></div>
  </div>
}
