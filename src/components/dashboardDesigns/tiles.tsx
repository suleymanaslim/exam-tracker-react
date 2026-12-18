import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Award, BookOpenCheck, CalendarClock, Check, Crown, Flame, Gauge, Lock, MoreHorizontal, Play, RotateCcw, Shield, Star, Target, Timer, TrendingUp, Trophy } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { DashboardModel, FeatureKey } from './model'
import { FEATURES, duration, percent, saveFeature, savedFeature, shortDuration, treemapRows } from './model'
import { CommunityList, CountdownSelect, QuickStart, ReportButtons, Ring, QuestionMeter } from './parts'

type M = { model: DashboardModel }

export function Tile({ className = '', title, icon: Icon, action, children, label }: { className?: string; title?: string; icon?: LucideIcon; action?: React.ReactNode; children: React.ReactNode; label?: string }) {
  return <section className={`bn-tile ${className}`} aria-label={label ?? title}>
    {(title || action) && <header className="bn-head"><p className="bn-kicker">{Icon && <Icon size={14} />}{title}</p>{action}</header>}
    {children}
  </section>
}

/** The swappable tile: its "⋯" menu picks what it shows, and the choice is kept for the next visit. */
export function FeatureTile({ model: m, className = '' }: M & { className?: string }) {
  const [feature, setFeature] = useState<FeatureKey>(savedFeature)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (event: Event) => { if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [open])
  const choose = (key: FeatureKey) => { setFeature(key); saveFeature(key); setOpen(false) }
  const best = m.days.reduce((a, d) => d.studied > a.studied ? d : a, m.days[0])
  const c = m.countdown
  const view: { icon: LucideIcon; title: string; value: string; unit: string; note?: string; extra?: React.ReactNode } =
    feature === 'countdown' ? { icon: CalendarClock, title: 'Geri sayım', value: c.days === null ? '—' : String(Math.abs(c.days)), unit: c.days === null ? 'tarih belirlenmemiş' : c.days < 0 ? 'gün geçti' : 'gün kaldı', note: c.dateLabel ?? undefined, extra: <CountdownSelect model={m} /> }
    : feature === 'today' ? { icon: Timer, title: 'Bugün', value: duration(m.today.studied), unit: m.today.planned ? `hedef ${duration(m.today.planned)}` : 'bugün için hedef yok', note: m.today.planned ? `%${percent(m.today.studied, m.today.planned)} tamamlandı` : undefined }
    : feature === 'pace' ? { icon: Gauge, title: 'Haftalık tempo', value: m.week.remaining > 0 ? duration(m.week.pace) : 'Hedefte', unit: m.week.remaining > 0 ? `kalan ${m.week.daysLeft} günün her birinde` : 'haftalık hedefe ulaştın', note: `${duration(m.week.studied)} / ${duration(m.week.planned)}` }
    : feature === 'questions' ? { icon: BookOpenCheck, title: 'Bugünkü sorular', value: m.questions.today.toLocaleString('tr-TR'), unit: 'soru çözüldü', note: m.questions.target ? `Haftada ${m.questions.solved}/${m.questions.target}` : undefined }
    : feature === 'best' ? { icon: TrendingUp, title: 'En verimli gün', value: best.studied ? best.label : '—', unit: best.studied ? duration(best.studied) : 'henüz kayıt yok', note: 'bu hafta' }
    : { icon: Flame, title: 'Seri', value: String(m.streak), unit: 'gün kesintisiz', note: m.today.studied > 0 ? 'Bugün kayıtta' : 'Bugün bir oturum seriyi korur' }
  return <section ref={root} className={`bn-tile bn-feature ${className}`} aria-label={view.title}>
    <header className="bn-head"><p className="bn-kicker"><view.icon size={14} />{view.title}</p>
      <button type="button" className="bn-more" aria-label="Bu karoda gösterilecek bilgiyi seç" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(v => !v)}><MoreHorizontal size={18} /></button>
    </header>
    {open && <div className="bn-menu" role="menu">{FEATURES.map(f => <button key={f.key} type="button" role="menuitemradio" aria-checked={feature === f.key} onClick={() => choose(f.key)}>{f.label}{feature === f.key && <Check size={14} />}</button>)}</div>}
    <strong className="bn-feature-value">{view.value}</strong>
    <span className="bn-feature-unit">{view.unit}</span>
    {view.note && <small className="bn-feature-note">{view.note}</small>}
    {view.extra && <div className="bn-feature-extra">{view.extra}</div>}
  </section>
}

export function TodaySummary({ model: m }: M) {
  const pct = m.today.planned > 0 ? percent(m.today.studied, m.today.planned) : null
  return <div className="bn-today-summary">
    <div className="bn-today-figures"><strong>{pct === null ? '—' : `%${pct}`}</strong><span>bugünkü hedef</span></div>
    <div className="bn-meter" role="progressbar" aria-label="Günlük hedef ilerlemesi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? 0}><i style={{ width: `${pct ?? 0}%` }} /></div>
    <div className="bn-stats"><span><b>{duration(m.today.studied)}</b> çalışıldı</span><span><b>{m.today.planned ? duration(Math.max(0, m.today.planned - m.today.studied)) : '—'}</b> kaldı</span><span><b>{m.tasks.filter(t => t.done).length}/{m.tasks.length}</b> görev</span></div>
  </div>
}

export function TaskList({ model: m, compact = false }: M & { compact?: boolean }) {
  const [quick, setQuick] = useState(false)
  return <>
    {m.tasks.length === 0 ? <div className="bn-empty">Bugün için plan yok. <button type="button" className="dd-link" onClick={m.openPlan}>Planına git</button></div>
      : <ul className={`bn-tasks${compact ? ' is-compact' : ''}`}>{m.tasks.map(t => <li key={t.id} className={`${t.done ? 'is-done' : ''}${t.id === m.nextTask?.id ? ' is-next' : ''}`} style={{ ['--c' as string]: t.color }}>
        <button type="button" disabled={t.disabled} onClick={t.start}>
          <span className="bn-task-icon">{t.done ? <Check size={14} /> : <Play size={12} fill="currentColor" />}</span>
          <span className="dd-copy"><strong>{t.title}</strong>{!compact && <span>{t.subtitle}</span>}</span>
          <span className="bn-task-time">{!compact && <small>{t.kind}</small>}<b>{t.studied && !t.done ? `${shortDuration(t.studied)} / ` : ''}{duration(t.minutes)}</b></span>
        </button>
      </li>)}</ul>}
    <QuickStart model={m} open={quick} onToggle={() => setQuick(v => !v)} />
  </>
}

export function NextTask({ model: m }: M) {
  const next = m.nextTask
  if (!next) return <div className="bn-next is-empty"><p className="bn-kicker">Sıradaki görev</p><h2>{m.tasks.length ? 'Bugünün listesi bitti' : 'Bugün için plan yok'}</h2><p>{m.tasks.length ? 'İstersen plansız bir oturum aç ya da dünü tekrar et.' : 'Haftalık veya video planına eklediklerin burada görünür.'}</p><button type="button" className="bn-btn is-light" onClick={m.openPlan}>Planı aç</button></div>
  const later = m.tasks.filter(t => !t.done && t.id !== next.id).slice(0, 3)
  return <div className="bn-next">
    <p className="bn-kicker">Sıradaki görev</p>
    <h2>{next.title}</h2>
    <p>{next.subtitle}</p>
    <div className="bn-next-meta"><span>{next.kind}</span><span>{duration(next.minutes)}</span>{next.studied > 0 && <span>{duration(next.studied)} yapıldı</span>}</div>
    <button type="button" className="bn-btn is-light" disabled={next.disabled} onClick={next.start}><Play size={16} fill="currentColor" /> Çalışmaya başla</button>
    {later.length > 0 && <div className="bn-next-later"><span>Sonra</span>{later.map(t => <button type="button" key={t.id} disabled={t.disabled} onClick={t.start} style={{ ['--c' as string]: t.color }}><i /><strong>{t.title}</strong><b>{duration(t.minutes)}</b></button>)}</div>}
  </div>
}

export function WeekBars({ model: m, showPace = true }: M & { showPace?: boolean }) {
  const max = Math.max(60, ...m.days.flatMap(d => [d.planned, d.studied]))
  return <>
    <div className="bn-week-sum"><strong>{duration(m.week.studied)}</strong><span>/ {duration(m.week.planned)}</span><em>{m.week.percent === null ? 'Plan yok' : `%${m.week.percent}`}</em></div>
    <div className="bn-bars">{m.days.map(d => <div key={d.label} className={d.isToday ? 'is-today' : ''} title={`${d.label}: ${duration(d.studied)} / ${duration(d.planned)}`}>
      <em>{d.studied ? shortDuration(d.studied) : ''}</em>
      <span className="bn-bar-col"><i className="is-plan" style={{ height: `${d.planned / max * 100}%` }} /><i style={{ height: `${d.studied / max * 100}%` }} /></span>
      <small>{d.label}</small>
    </div>)}</div>
    {showPace && m.week.remaining > 0 && <p className="bn-note">Hedefe yetişmek için kalan günlerde günde <b>{duration(m.week.pace)}</b></p>}
  </>
}

export function StreakDays({ model: m }: M) {
  return <div className="bn-streak-days">{m.days.map((d, i) => <span key={d.label} className={`${d.studied > 0 ? 'is-on' : ''}${d.isToday ? ' is-today' : ''}${i > m.todayIdx ? ' is-future' : ''}`} title={`${d.label}${d.studied ? `: ${duration(d.studied)}` : ''}`}>{d.label.slice(0, 2)}</span>)}</div>
}

export function SubjectMap({ model: m }: M) {
  if (m.subjects.length === 0) return <p className="bn-empty">İlk çalışmandan sonra ders haritan burada oluşur.</p>
  return <div className="bn-treemap">{treemapRows(m.subjects).map((row, r) => <div key={r} style={{ flex: row.reduce((s, i) => s + i.mins, 0) }}>{row.map(s => <span key={s.id} style={{ flex: s.mins, background: s.color }} title={`${s.name}: ${duration(s.mins)}`}><b>{s.name}</b><small>{duration(s.mins)}</small></span>)}</div>)}</div>
}

export function SubjectBars({ model: m }: M) {
  if (m.subjects.length === 0) return <p className="bn-empty">Bu hafta henüz çalışma yok.</p>
  return <ul className="bn-subject-bars">{m.subjects.map(s => <li key={s.id}><span>{s.name}</span><b>{duration(s.mins)}</b><div className="bn-meter is-thin"><i style={{ width: `${percent(s.mins, m.subjects[0].mins)}%`, background: s.color }} /></div></li>)}</ul>
}

export function ExamChips({ model: m }: M) {
  return <div className="bn-chips">{m.examTime.map(e => <span key={e.id}><e.icon size={14} />{e.name}<b>{duration(e.mins)}</b></span>)}</div>
}

export function QuestionsBox({ model: m, ring = true }: M & { ring?: boolean }) {
  return <div className="bn-questions">
    {ring && <Ring value={m.questions.progress ?? 0} size={88} stroke={10} color="#4269a8" track="#e3e9f0"><b>%{m.questions.progress ?? 0}</b></Ring>}
    <QuestionMeter model={m} compact />
  </div>
}

export function QuestionsTile({ model: m, className = '', ring = true }: M & { className?: string; ring?: boolean }) {
  return <Tile className={`bn-q-tile ${className}`} title="Soru hedefi" icon={BookOpenCheck} action={<button type="button" className="bn-corner" aria-label="Soru planını aç" onClick={m.openQuestions}><ArrowUpRight size={16} /></button>}><QuestionsBox model={m} ring={ring} /></Tile>
}

export function ReviewTile({ model: m, className = '', limit = 4 }: M & { className?: string; limit?: number }) {
  return <Tile className={`bn-review ${className}`} title="Dünü hatırla" icon={RotateCcw}>
    {m.review.length === 0 ? <p className="bn-empty">Dün için çalışma kaydı yok.</p> : <div className="bn-review-list">{m.review.slice(0, limit).map(r => <button type="button" key={r.key} disabled={m.busy} onClick={r.start}><span className="dd-copy"><strong>{r.title}</strong>{r.subtitle && <span>{r.subtitle}</span>}</span><b>{duration(r.mins)}</b><Play size={12} /></button>)}</div>}
  </Tile>
}

export function CommunityTile({ model: m, className = '', podium = true }: M & { className?: string; podium?: boolean }) {
  if (!m.community.visible) return null
  const top = m.community.entries
  return <Tile className={`bn-community ${className}`} title="Birlikte ilerliyoruz" icon={Trophy}>
    <div className={podium && top.length ? 'bn-community-body' : ''}>
      {podium && top.length > 0 && <div className="bn-podium">{[1, 0, 2].map(i => top[i] && <div key={i} className={`bn-step bn-step-${i + 1}`}><span>{top[i].name.slice(0, 1).toUpperCase()}</span><b>{top[i].name}</b><small>{duration(top[i].total)}</small><i>{i + 1}</i></div>)}</div>}
      <div><CommunityList model={m} /></div>
    </div>
  </Tile>
}

export function MapTile({ model: m, className = '' }: M & { className?: string }) {
  return <Tile className={`bn-map ${className}`} title="Ders haritası · bu hafta" action={<ReportButtons model={m} />}><SubjectMap model={m} /><ExamChips model={m} /></Tile>
}

/** Today's plan as one horizontal strip; each block is as wide as its planned time. */
export function DayStrip({ model: m }: M) {
  if (m.tasks.length === 0) return null
  const total = m.tasks.reduce((s, t) => s + Math.max(t.minutes, 10), 0)
  let start = 0
  return <div className="bn-strip">{m.tasks.map(t => { const left = start; start += Math.max(t.minutes, 10); return <button type="button" key={t.id} disabled={t.disabled} onClick={t.start} className={`${t.done ? 'is-done' : ''}${t.id === m.nextTask?.id ? ' is-next' : ''}`} style={{ flex: Math.max(t.minutes, 10), ['--c' as string]: t.color }} title={`${t.title} · ${duration(t.minutes)}`} aria-label={`${t.title}, ${duration(t.minutes)}${t.done ? ', tamamlandı' : ''}`} data-offset={Math.round(left / total * 100)}>
    <i style={{ width: `${percent(t.studied, t.minutes)}%` }} /><span>{t.title}</span><small>{duration(t.minutes)}</small>
  </button> })}</div>
}

const SIZE = 300, C = SIZE / 2
function point(r: number, deg: number) { const a = (deg - 90) * Math.PI / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)] }
function arc(r: number, from: number, to: number) {
  if (to - from >= 359.99) to = from + 359.99
  const [x1, y1] = point(r, from), [x2, y2] = point(r, to)
  return `M ${x1} ${y1} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`
}
/** The day as one dial: each task is an arc as long as its planned time, filled as it is studied. */
export function Dial({ model: m }: M) {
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
  const weekPct = Math.min(100, m.week.percent ?? 0)
  const next = m.nextTask
  return <div className="bn-dial-wrap">
    <div className="bn-dial">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`Bugün ${duration(m.today.studied)} çalışıldı, hedef ${duration(m.today.planned)}`}>
        {segments.length === 0 && <circle cx={C} cy={C} r={128} className="bn-dial-empty" />}
        {segments.map(({ t, from, to, done }) => <g key={t.id} className={`bn-seg${focus && focus !== t.id ? ' is-dim' : ''}`} style={{ ['--c' as string]: t.color }}>
          <path d={arc(128, from, to)} className="bn-seg-track" />
          {done > from + .5 && <path d={arc(128, from, done)} className="bn-seg-fill" />}
        </g>)}
        <circle cx={C} cy={C} r={104} className="bn-dial-week-track" />
        <path d={arc(104, 0, Math.max(.5, weekPct * 3.6))} className="bn-dial-week" />
      </svg>
      <div className="bn-dial-core">
        <span>{m.today.planned ? (left ? 'bugün kalan' : 'hedef tamam') : 'bugün'}</span>
        <strong>{m.today.planned ? (left ? duration(left) : '✓') : duration(m.today.studied)}</strong>
        <small>{duration(m.today.studied)} / {m.today.planned ? duration(m.today.planned) : 'plan yok'}</small>
        {next && <button type="button" className="bn-btn" disabled={next.disabled} onClick={next.start}><Play size={13} fill="currentColor" /> Başla</button>}
      </div>
    </div>
    <ul className="bn-dial-legend">{m.tasks.map(t => <li key={t.id} className={t.done ? 'is-done' : ''} style={{ ['--c' as string]: t.color }}>
      <button type="button" disabled={t.disabled} onClick={t.start} onMouseEnter={() => setFocus(t.id)} onMouseLeave={() => setFocus(null)} onFocus={() => setFocus(t.id)} onBlur={() => setFocus(null)}>
        <i /><span className="dd-copy"><strong>{t.title}</strong><span>{t.subtitle}</span></span><b>{t.studied && !t.done ? `${shortDuration(t.studied)} / ` : ''}{duration(t.minutes)}</b>
      </button>
    </li>)}</ul>
    {m.tasks.length === 0 && <p className="bn-empty">Bugün plan yok; plansız bir oturumla başlayabilirsin.</p>}
    <p className="bn-note">Dış halka bugünün görevleri, iç halka haftalık hedef (%{m.week.percent ?? 0}).</p>
  </div>
}

export function Badges({ model: m }: M) {
  const badges = [
    { title: '3 gün seri', on: m.streak >= 3, icon: Flame },
    { title: '7 gün seri', on: m.streak >= 7, icon: Crown },
    { title: 'Haftanın yarısı', on: (m.week.percent ?? 0) >= 50, icon: Shield },
    { title: 'Haftalık hedef', on: (m.week.percent ?? 0) >= 100, icon: Award },
    { title: '100 soru', on: m.questions.solved >= 100, icon: Target },
    { title: '500 soru', on: m.questions.solved >= 500, icon: Star },
  ]
  return <div className="bn-badges">{badges.map(b => <span key={b.title} className={b.on ? 'is-on' : ''} title={b.on ? `${b.title} kazanıldı` : `${b.title} henüz kazanılmadı`}>{b.on ? <b.icon size={18} /> : <Lock size={15} />}<small>{b.title}</small></span>)}</div>
}
