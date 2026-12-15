import { useState } from 'react'
import { Play } from 'lucide-react'
import './gazete.css'
import type { DashboardModel } from './model'
import { duration, percent } from './model'
import { CommunityMessage, CountdownSelect, QuickStart, ReportButtons, VocabTools, QuestionMeter } from './parts'

function headline(m: DashboardModel) {
  const left = Math.max(0, m.today.planned - m.today.studied)
  if (m.today.planned > 0 && left === 0) return { title: 'Günün hedefi tamamlandı', deck: `${duration(m.today.studied)} çalıştın. Bundan sonrası bonus.` }
  if (m.today.planned > 0 && m.today.studied > 0) return { title: `Hedefe ${duration(left)} kaldı`, deck: `Bugün ${duration(m.today.studied)} çalıştın; sıradaki: ${m.nextTask?.title ?? 'plansız oturum'}.` }
  if (m.today.planned > 0) return { title: `Bugün seni ${duration(m.today.planned)} çalışma bekliyor`, deck: `${m.tasks.length} başlık, ilki ${m.tasks[0]?.title ?? ''}. Kahveni al, ilk oturumu aç.` }
  return { title: 'Bugünün sayfası henüz boş', deck: 'Planına bir görev ekle ya da plansız bir oturumla başla.' }
}

export default function GazeteDesign({ model: m }: { model: DashboardModel }) {
  const [quick, setQuick] = useState(false)
  const news = headline(m)
  const maxDay = Math.max(60, ...m.days.map(d => Math.max(d.planned, d.studied)))
  const quotes = m.community.entries.filter(e => e.message).slice(0, 3)
  const best = m.days.reduce((a, d) => d.studied > a.studied ? d : a, m.days[0])
  return <article className="dd dd-gazete">
    <header className="gz-mast">
      <div className="gz-mast-row"><span>Sayı {m.streak} · {m.streak} günlük seri</span><span>{m.dateLabel}</span><ReportButtons model={m} /></div>
      <h1>Çalışma Postası</h1>
      <div className="gz-mast-row gz-ticker"><span>HAFTA %{m.week.percent ?? 0}</span><span>{duration(m.week.studied)} ÇALIŞILDI</span><span>SORU {m.questions.solved}{m.questions.target ? `/${m.questions.target}` : ''}</span><span>{m.countdown.name ? `${m.countdown.name.toUpperCase()} ${m.countdown.days ?? '?'} GÜN` : 'SINAV TARİHİ YOK'}</span></div>
    </header>

    <section className="gz-lead">
      <p className="gz-kicker">Manşet · {m.name}</p>
      <h2>{news.title}</h2>
      <p className="gz-deck">{news.deck}</p>
    </section>

    <div className="gz-columns">
      <section className="gz-col gz-agenda">
        <h3>Gündem</h3>
        {m.tasks.length === 0 ? <p className="gz-empty">Bugün için planlanmış bir başlık yok. <button type="button" className="dd-link" onClick={m.openPlan}>Planı aç</button></p> : <ol>{m.tasks.map((t, i) => <li key={t.id} className={t.done ? 'is-done' : ''}>
          <span className="gz-num">{i + 1}</span>
          <div><strong>{t.title}</strong><em>{t.subtitle}</em><small>{t.kind} · {duration(t.minutes)}{t.done ? ' · tamamlandı' : t.studied ? ` · ${duration(t.studied)} yapıldı` : ''}</small></div>
          <button type="button" aria-label={`${t.title} çalışmasını başlat`} disabled={t.disabled} onClick={t.start}><Play size={14} /></button>
        </li>)}</ol>}
        <QuickStart model={m} open={quick} onToggle={() => setQuick(v => !v)} />
      </section>

      <section className="gz-col">
        <h3>Rakamlarla hafta</h3>
        <div className="gz-figures">
          <div><strong>{duration(m.week.studied)}</strong><span>çalışılan / {duration(m.week.planned)} hedef</span></div>
          <div><strong>{m.streak}</strong><span>gün kesintisiz</span></div>
          <div><strong>{best.studied ? best.label : '—'}</strong><span>haftanın en verimli günü{best.studied ? ` (${duration(best.studied)})` : ''}</span></div>
        </div>
        <figure className="gz-chart">
          <div>{m.days.map(d => <span key={d.label} className={d.isToday ? 'is-today' : ''}><i className="gz-plan" style={{ height: `${d.planned / maxDay * 100}%` }} /><i style={{ height: `${d.studied / maxDay * 100}%` }} /><small>{d.label}</small></span>)}</div>
          <figcaption>Şekil 1. Günlük çalışma (dolu) ve hedef (çerçeve).</figcaption>
        </figure>
        {m.week.remaining > 0 && <p className="gz-analysis"><b>Analiz:</b> Kalan {m.week.daysLeft} günün her birinde ortalama {duration(m.week.pace)} çalışırsan haftalık hedef kapanır.</p>}
        <h3 className="gz-sub">Ders sayfaları</h3>
        {m.subjects.length === 0 ? <p className="gz-empty">Henüz kayıt yok.</p> : <ul className="gz-leaders">{m.subjects.map(s => <li key={s.id}><span>{s.name}</span><i /><b>{duration(s.mins)}</b></li>)}</ul>}
      </section>

      <aside className="gz-col gz-aside">
        <div className="gz-box">
          <h3>Geri sayım</h3>
          <CountdownSelect model={m} />
          <strong>{m.countdown.days === null ? '—' : Math.abs(m.countdown.days)}</strong>
          <span>{m.countdown.days === null ? 'tarih belirlenmemiş' : m.countdown.days < 0 ? 'gün önce' : 'gün kaldı'}{m.countdown.dateLabel ? ` · ${m.countdown.dateLabel}` : ''}</span>
        </div>
        <div className="gz-box gz-q"><h3>Soru bülteni</h3><QuestionMeter model={m} /><button type="button" className="dd-link" onClick={m.openQuestions}>Soru planına git</button></div>
        <div><h3>Dünden notlar</h3>{m.review.length === 0 ? <p className="gz-empty">Dün kayıt yok.</p> : <ul className="gz-review">{m.review.map(r => <li key={r.key}><button type="button" disabled={m.busy} onClick={r.start}><strong>{r.title}</strong>{r.subtitle && <em>{r.subtitle}</em>}<small>{duration(r.mins)} · tekrar et →</small></button></li>)}</ul>}</div>
        <div><h3>Sınav masaları</h3><ul className="gz-leaders">{m.examTime.map(e => <li key={e.id}><span>{e.name}</span><i /><b>{duration(e.mins)}</b></li>)}</ul></div>
      </aside>
    </div>

    {m.community.visible && <section className="gz-readers">
      <h3>Okur köşesi · günün sıralaması</h3>
      <div className="gz-readers-grid">
        <ol className="gz-rank">{m.community.entries.map((u, i) => <li key={u.user_id}><span>{i + 1}.</span><b>{u.name}</b><i /><em>{duration(u.total)}</em></li>)}</ol>
        <div className="gz-quotes">{quotes.length === 0 ? <p className="gz-empty">Bugün henüz not bırakan yok.</p> : quotes.map(q => <blockquote key={q.user_id}>“{q.message}”<cite>— {q.name}</cite></blockquote>)}
          {m.community.sharing && <CommunityMessage model={m} />}</div>
      </div>
    </section>}
    <footer className="gz-foot"><span>Bugünün ilerlemesi %{percent(m.today.studied, m.today.planned)}</span><span>Plan: {duration(m.split.regular)} ders · {duration(m.split.video)} video</span></footer>
    <VocabTools model={m} />
  </article>
}
