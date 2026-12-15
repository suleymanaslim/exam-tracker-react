import { useState } from 'react'
import { Award, BookOpenCheck, Check, Crown, Flame, Lock, Play, RotateCcw, Shield, Star, Swords, Target, Zap } from 'lucide-react'
import './gorev.css'
import type { DashboardModel } from './model'
import { duration, percent } from './model'
import { CommunityList, CountdownSelect, QuickStart, ReportButtons, VocabTools } from './parts'

const LEVEL_XP = 300
// Winding path through seven day nodes (viewBox 700x150).
const NODES = [[40, 100], [140, 45], [240, 105], [350, 50], [460, 105], [560, 45], [660, 100]] as const
const PATH = 'M40 100 C 90 100, 90 45, 140 45 S 190 105, 240 105 S 300 50, 350 50 S 410 105, 460 105 S 510 45, 560 45 S 610 100, 660 100'

export default function GorevDesign({ model: m }: { model: DashboardModel }) {
  const [quick, setQuick] = useState(false)
  const xp = Math.round(m.week.studied)
  const level = Math.floor(xp / LEVEL_XP) + 1
  const levelPct = percent(xp % LEVEL_XP, LEVEL_XP)
  const studiedToday = m.today.studied > 0
  const bonus = [
    { id: 'streak', icon: Flame, title: 'Seriyi koru', text: studiedToday ? `${m.streak}. gün kayıtta` : 'Bugün en az bir oturum tamamla', done: studiedToday, xp: 20 },
    { id: 'questions', icon: BookOpenCheck, title: 'Soru avı', text: m.questions.today ? `Bugün ${m.questions.today} soru çözüldü` : 'Bugün soru çözümü kaydet', done: m.questions.today > 0, xp: 30, action: m.openQuestions },
    ...(m.review[0] ? [{ id: 'review', icon: RotateCcw, title: 'Dünü tekrar et', text: `${m.review[0].title} · kısa tekrar`, done: false, xp: 15, action: m.review[0].start }] : []),
  ]
  const badges = [
    { title: '3 gün seri', on: m.streak >= 3, icon: Flame },
    { title: '7 gün seri', on: m.streak >= 7, icon: Crown },
    { title: 'Haftanın yarısı', on: (m.week.percent ?? 0) >= 50, icon: Shield },
    { title: 'Haftalık hedef', on: (m.week.percent ?? 0) >= 100, icon: Award },
    { title: '100 soru', on: m.questions.solved >= 100, icon: Target },
    { title: '500 soru', on: m.questions.solved >= 500, icon: Star },
  ]
  return <div className="dd dd-gorev">
    <header className="gv-hero">
      <div className="gv-avatar"><span>{m.name.slice(0, 1).toUpperCase()}</span><b>Sv {level}</b></div>
      <div className="gv-hero-copy">
        <p>{m.dateLabel}</p>
        <h1>{m.name}, bugünün görevleri hazır</h1>
        <div className="gv-xp"><div className="gv-xp-bar" role="progressbar" aria-label="Seviye ilerlemesi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={levelPct}><i style={{ width: `${levelPct}%` }} /></div><span><Zap size={13} /> {xp % LEVEL_XP}/{LEVEL_XP} XP · Seviye {level + 1}'e {LEVEL_XP - xp % LEVEL_XP} XP</span></div>
        <small>1 dakika çalışma = 1 XP · seviye her pazartesi sıfırlanır</small>
      </div>
      <div className="gv-flame"><Flame size={30} /><strong>{m.streak}</strong><span>gün seri</span></div>
    </header>

    <section className="gv-card gv-path">
      <div className="gv-head"><h2>Haftanın yolu</h2><span>{m.week.percent === null ? 'Plan yok' : `%${m.week.percent} tamamlandı`}</span></div>
      <svg viewBox="0 0 700 150" className="gv-map" role="img" aria-label="Haftanın günlerine göre ilerleme yolu">
        <path d={PATH} className="gv-road" />
        <path d={PATH} className="gv-road-done" style={{ strokeDasharray: 1000, strokeDashoffset: 1000 - 1000 * Math.min(6, m.todayIdx) / 6 }} pathLength={1000} />
        {m.days.map((d, i) => {
          const [x, y] = NODES[i]
          const pct = d.planned > 0 ? Math.min(100, d.studied / d.planned * 100) : d.studied > 0 ? 100 : 0
          const state = d.isToday ? 'is-today' : i < m.todayIdx ? (pct >= 100 ? 'is-won' : d.studied > 0 ? 'is-part' : 'is-miss') : 'is-future'
          const r = 22, c = 2 * Math.PI * r
          return <g key={d.label} className={`gv-node ${state}`} transform={`translate(${x} ${y})`}>
            <circle r={r} className="gv-node-bg" />
            <circle r={r} className="gv-node-arc" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform="rotate(-90)" />
            <text y="5" textAnchor="middle">{pct >= 100 ? '★' : d.label}</text>
            <text y={y > 70 ? 42 : -32} textAnchor="middle" className="gv-node-label">{d.studied ? duration(d.studied) : d.isToday ? 'bugün' : ''}</text>
          </g>
        })}
      </svg>
      {m.week.remaining > 0 && <p className="gv-tip"><Swords size={14} /> Hafta hedefi için kalan {m.week.daysLeft} günün her birinde <b>{duration(m.week.pace)}</b> yeter.</p>}
    </section>

    <div className="gv-cols">
      <section className="gv-card gv-quests">
        <div className="gv-head"><h2>Günlük görevler</h2><span>{m.tasks.filter(t => t.done).length}/{m.tasks.length} tamam</span></div>
        <ul>{m.tasks.map(t => <li key={t.id} className={t.done ? 'is-done' : ''} style={{ ['--c' as string]: t.color }}>
          <button type="button" disabled={t.disabled} onClick={t.start}>
            <span className="gv-check">{t.done ? <Check size={16} /> : <Play size={13} fill="currentColor" />}</span>
            <span className="dd-copy"><strong>{t.title}</strong><span>{t.subtitle} · {t.kind}</span>
              {t.minutes > 0 && <span className="gv-mini"><i style={{ width: `${percent(t.studied, t.minutes)}%` }} /></span>}</span>
            <span className="gv-reward">+{Math.round(t.minutes)} XP<small>{duration(t.minutes)}</small></span>
          </button>
        </li>)}</ul>
        {m.tasks.length === 0 && <p className="dd-empty">Bugün için plan görevi yok. <button type="button" className="dd-link" onClick={m.openPlan}>Plan oluştur</button></p>}
        <h3 className="gv-sub">Bonus görevler</h3>
        <ul className="gv-bonus">{bonus.map(b => <li key={b.id} className={b.done ? 'is-done' : ''}>
          <button type="button" disabled={!b.action} onClick={b.action}><span className="gv-check"><b.icon size={15} /></span><span className="dd-copy"><strong>{b.title}</strong><span>{b.text}</span></span><span className="gv-reward">{b.done ? <Check size={15} /> : `+${b.xp} XP`}</span></button>
        </li>)}</ul>
        <QuickStart model={m} open={quick} onToggle={() => setQuick(v => !v)} />
      </section>

      <div className="gv-side">
        <section className="gv-card gv-boss">
          <p className="gv-boss-label"><Swords size={14} /> Büyük sınav</p>
          <CountdownSelect model={m} />
          <strong>{m.countdown.days === null ? '—' : Math.abs(m.countdown.days)}</strong>
          <span>{m.countdown.days === null ? 'Tarih belirlenmemiş' : m.countdown.days < 0 ? 'gün önce geçti' : `gün kaldı${m.countdown.dateLabel ? ` · ${m.countdown.dateLabel}` : ''}`}</span>
        </section>
        <section className="gv-card">
          <div className="gv-head"><h2>Rozetler</h2><span>{badges.filter(b => b.on).length}/{badges.length}</span></div>
          <div className="gv-badges">{badges.map(b => <span key={b.title} className={b.on ? 'is-on' : ''} title={b.title}>{b.on ? <b.icon size={20} /> : <Lock size={16} />}<small>{b.title}</small></span>)}</div>
        </section>
        <section className="gv-card">
          <div className="gv-head"><h2>Yetenekler</h2><ReportButtons model={m} /></div>
          {m.subjects.length === 0 ? <p className="dd-empty">Bu hafta henüz çalışma yok.</p> : <ul className="gv-skills">{m.subjects.map(s => <li key={s.id}><span><b>{s.name}</b><small>Sv {Math.floor(s.mins / 60) + 1}</small></span><div className="gv-skill-bar"><i style={{ width: `${percent(s.mins, m.subjects[0].mins)}%`, background: s.color }} /></div><em>{duration(s.mins)}</em></li>)}</ul>}
        </section>
      </div>
    </div>

    <div className={`gv-cols${m.community.visible ? '' : ' is-single'}`}>
      {m.community.visible && <section className="gv-card"><div className="gv-head"><h2><Crown size={16} /> Günün ligi</h2></div><CommunityList model={m} /></section>}
      <section className="gv-card"><div className="gv-head"><h2>Sınav cepheleri</h2><span>bu hafta</span></div>
        <div className="gv-fronts">{m.examTime.map(e => <div key={e.id} style={{ ['--c' as string]: e.color }}><e.icon size={18} /><span>{e.name}</span><b>{duration(e.mins)}</b></div>)}</div>
      </section>
    </div>
    <VocabTools model={m} />
  </div>
}
