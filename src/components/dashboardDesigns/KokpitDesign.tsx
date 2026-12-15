import { useState } from 'react'
import { CalendarClock, CheckCircle2, Flame, Gauge, Play, RotateCcw, Rocket, Trophy } from 'lucide-react'
import './kokpit.css'
import type { DashboardModel } from './model'
import { duration, greeting, percent, PALETTE } from './model'
import { CommunityList, CountdownSelect, QuickStart, ReportButtons, Ring, VocabTools, QuestionMeter } from './parts'

export default function KokpitDesign({ model: m }: { model: DashboardModel }) {
  const [quick, setQuick] = useState(false)
  const next = m.nextTask
  const after = next ? m.tasks.filter(t => !t.done && t.id !== next.id).slice(0, 2) : []
  const todayPct = m.today.planned > 0 ? percent(m.today.studied, m.today.planned) : m.today.studied > 0 ? 100 : 0
  const maxDay = Math.max(60, ...m.days.flatMap(d => [d.planned, d.studied]))
  const totalSubject = m.subjects.reduce((s, x) => s + x.mins, 0)
  return <div className="dd dd-kokpit">
    <header className="kp-top">
      <div><p className="kp-label">{m.dateLabel}</p><h1>{greeting()}, {m.name}</h1></div>
      <div className="kp-chips">
        <span className="kp-chip"><Flame size={15} /> {m.streak} gün seri</span>
        <span className="kp-chip kp-chip-count"><CalendarClock size={15} /><CountdownSelect model={m} /><b>{m.countdown.days === null ? 'tarih yok' : m.countdown.days < 0 ? `${-m.countdown.days} gün geçti` : `${m.countdown.days} gün`}</b></span>
      </div>
    </header>

    <section className="kp-hero">
      <article className="kp-next" aria-label="Sıradaki görev">
        <p className="kp-label"><Rocket size={13} /> {next ? 'SIRADAKİ GÖREV' : m.tasks.length ? 'BUGÜNÜN PLANI TAMAM' : 'PLAN BEKLENİYOR'}</p>
        {next ? <>
          <h2>{next.title}</h2>
          <p className="kp-sub">{next.subtitle}</p>
          <div className="kp-next-meta"><span>{next.kind}</span><span>{duration(next.minutes)}</span>{next.studied > 0 && <span>{duration(next.studied)} yapıldı</span>}</div>
          <button type="button" className="kp-launch" disabled={next.disabled} onClick={next.start}><Play size={18} fill="currentColor" /> Başlat</button>
          {after.length > 0 && <p className="kp-after">Sonra: {after.map(t => t.title).join(' · ')}</p>}
          <div className="kp-strip" aria-hidden="true">{m.tasks.map(t => <i key={t.id} className={t.done ? 'is-done' : t.id === next.id ? 'is-next' : ''} style={{ flex: Math.max(t.minutes, 10), ['--c' as string]: t.color }}><b style={{ width: `${percent(t.studied, t.minutes)}%` }} /></i>)}</div>
        </> : <>
          <h2>{m.tasks.length ? 'Harika, bugünün listesi bitti.' : 'Bugün için plan yok'}</h2>
          <p className="kp-sub">{m.tasks.length ? 'İstersen plansız bir oturum açabilir ya da dünü tekrar edebilirsin.' : 'Haftalık veya video planına eklediklerin burada görünür.'}</p>
          <button type="button" className="kp-launch is-ghost" onClick={m.openPlan}>Planı aç</button>
        </>}
      </article>

      <div className="kp-gauge">
        <Ring value={todayPct} size={208} stroke={16} color="url(#kp-grad)" track="rgba(255,255,255,.08)" label={`Bugünkü hedefin yüzde ${todayPct} tamamlandı`}>
          <span className="kp-gauge-pct">%{todayPct}</span>
          <span className="kp-gauge-sub">{duration(m.today.studied)}{m.today.planned ? ` / ${duration(m.today.planned)}` : ''}</span>
        </Ring>
        <svg width="0" height="0" aria-hidden="true"><defs><linearGradient id="kp-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5eead4" /><stop offset="1" stopColor="#818cf8" /></linearGradient></defs></svg>
        <p>{m.today.planned ? (m.today.studied >= m.today.planned ? 'Günlük hedef tamamlandı' : `${duration(m.today.planned - m.today.studied)} kaldı`) : 'Hedef yok'}</p>
        <small>Plan: {duration(m.split.regular)} ders · {duration(m.split.video)} video</small>
      </div>

      <div className="kp-instruments">
        <div className="kp-inst"><span><Gauge size={14} /> Hafta</span><strong>{m.week.percent === null ? '—' : `%${m.week.percent}`}</strong><div className="kp-bar"><i style={{ width: `${m.week.percent ?? 0}%` }} /></div><small>{duration(m.week.studied)} / {duration(m.week.planned)}</small></div>
        <div className="kp-inst"><span>Soru hedefi</span><QuestionMeter model={m} compact /><button type="button" className="kp-link" onClick={m.openQuestions}>Soru planı →</button></div>
        <div className="kp-inst kp-pace"><span>Tempo</span><strong>{m.week.remaining > 0 ? duration(m.week.pace) : 'Hedefte'}</strong><small>{m.week.remaining > 0 ? `hafta hedefine yetişmek için kalan ${m.week.daysLeft} günün her birinde` : 'Haftalık hedefe ulaştın'}</small></div>
      </div>
    </section>

    <section className="kp-grid">
      <div className="kp-panel kp-flight">
        <div className="kp-head"><h3>Uçuş planı <span>{m.tasks.filter(t => t.done).length}/{m.tasks.length}</span></h3><button type="button" className="kp-link" onClick={m.openPlan}>Planı aç →</button></div>
        <ol>{m.tasks.map(t => <li key={t.id} className={t.done ? 'is-done' : t.id === next?.id ? 'is-next' : ''}>
          <span className="kp-node" style={{ ['--c' as string]: t.color }}>{t.done && <CheckCircle2 size={14} />}</span>
          <button type="button" disabled={t.disabled} onClick={t.start}><span className="kp-copy"><strong>{t.title}</strong><span>{t.subtitle}</span></span><span className="kp-time">{t.kind} · {duration(t.minutes)}</span><Play size={13} /></button>
        </li>)}</ol>
        {m.tasks.length === 0 && <p className="dd-empty">Bugün için plan yok.</p>}
        <QuickStart model={m} open={quick} onToggle={() => setQuick(v => !v)} />
      </div>

      <div className="kp-panel kp-signal">
        <div className="kp-head"><h3>Haftalık sinyal</h3><span className="kp-legend"><i /> çalışılan <i className="is-plan" /> hedef</span></div>
        <div className="kp-bars">{m.days.map(d => <div key={d.label} className={d.isToday ? 'is-today' : ''} title={`${d.label}: ${duration(d.studied)} / ${duration(d.planned)}`}>
          <span className="kp-bar-value">{d.studied ? duration(d.studied) : '–'}</span>
          <span className="kp-bar-col"><i className="is-plan" style={{ height: `${d.planned / maxDay * 100}%` }} /><i style={{ height: `${d.studied / maxDay * 100}%` }} /></span>
          <span className="kp-bar-day">{d.label}</span>
        </div>)}</div>
        <div className="kp-head kp-head-sub"><h3>Ders dağılımı</h3><ReportButtons model={m} /></div>
        {m.subjects.length === 0 ? <p className="dd-empty">İlk çalışmandan sonra dağılım burada görünür.</p> : <>
          <div className="kp-stack" role="img" aria-label="Bu haftaki ders dağılımı">{m.subjects.map((s, i) => <i key={s.id} style={{ flex: s.mins, background: PALETTE[i % PALETTE.length] }} />)}</div>
          <ul className="kp-legend-list">{m.subjects.map((s, i) => <li key={s.id}><i style={{ background: PALETTE[i % PALETTE.length] }} /><span>{s.name}</span><b>{duration(s.mins)}</b><small>%{percent(s.mins, totalSubject)}</small></li>)}</ul>
        </>}
        <div className="kp-exams">{m.examTime.map(e => <span key={e.id}><e.icon size={14} /> {e.name} <b>{duration(e.mins)}</b></span>)}</div>
      </div>
    </section>

    <section className={`kp-grid kp-grid-low${m.community.visible ? '' : ' is-single'}`}>
      {m.community.visible && <div className="kp-panel"><div className="kp-head"><h3><Trophy size={15} /> Birlikte ilerliyoruz</h3><small>bugün</small></div><CommunityList model={m} /></div>}
      <div className="kp-panel"><div className="kp-head"><h3><RotateCcw size={15} /> Dünü hatırla</h3><small>kısa tekrar</small></div>
        {m.review.length === 0 ? <p className="dd-empty">Dün için çalışma kaydı yok.</p> : <div className="kp-review">{m.review.map(r => <button type="button" key={r.key} disabled={m.busy} onClick={r.start}><span className="kp-copy"><strong>{r.title}</strong><span>{r.subtitle}</span></span><b>{duration(r.mins)}</b><Play size={13} /></button>)}</div>}
      </div>
    </section>
    <VocabTools model={m} />
  </div>
}
