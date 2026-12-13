import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight, BookOpenCheck, Bot, CalendarDays, Check, ChevronLeft, ChevronRight, CircleCheck, CircleDashed, ClipboardCopy, Clock3,
  Compass, Download, GraduationCap, ListChecks, MessageSquareText, Minus, Sparkles, Target, TriangleExclamationPoint, Video, X,
} from 'lucide-react'
import { supabase, getCurrentUser } from '../lib/supabase'
import { useAdminStore } from '../lib/adminStore'
import { localDayKey, mondayOf } from '../lib/statsPeriod'
import { profileNameLabel } from '../lib/profileName'
import { addDays, minutesLabel, promptContext } from '../lib/weeklyPlanner'
import { readPlannerContext } from '../lib/weeklyPlanData'
import {
  DEFAULT_REVIEW_PROMPT, buildReviewExport, buildWeeklyReview, extractPlanJson, fillReviewPrompt,
  type DayReview, type DayStatus, type ReviewData, type ReviewSuggestion, type TaskStatus,
} from '../lib/weeklyReview'
import type { WeeklyReview as ReviewModel } from '../lib/weeklyReview'
import { readWeeklyReviewData, saveReviewNote } from '../lib/weeklyReviewData'
import './Plan.css'
import './Admin.css'
import './AdminTools.css'
import './WeeklyReview.css'

interface Profile { id: string; display_name: string | null; email: string | null; role: string | null }
type NoteState = { text: string; saved: string; state: 'idle' | 'saving' | 'saved' | 'error' }

const SHORT_DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
const formatTR = (key: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) => new Date(`${key}T12:00:00`).toLocaleDateString('tr-TR', opts)
const pct = (value: number | null) => value == null ? '—' : `%${Math.round(value * 100)}`
const DAY_LABEL: Record<DayStatus, string> = { good: 'İyi', partial: 'Kısmen', missed: 'Çalışılmadı', rest: 'Boş gün', today: 'Bugün', upcoming: 'Henüz' }
const TASK_LABEL: Record<TaskStatus, string> = { done: 'Tamamlandı', partial: 'Yarım', missed: 'Yapılmadı', upcoming: 'Henüz' }
const TONE_ICON = { focus: Target, warn: TriangleExclamationPoint, good: CircleCheck, info: Compass }

/** Pazartesi ve Salı açılınca biten haftayı, diğer günler içinde bulunulan haftayı gösterir. */
function defaultWeek() {
  const now = new Date(), monday = localDayKey(mondayOf(now))
  return now.getDay() === 1 || now.getDay() === 2 ? addDays(monday, -7) : monday
}

function StatusIcon({ status }: { status: TaskStatus }) {
  const Icon = status === 'done' ? Check : status === 'missed' ? X : status === 'partial' ? CircleDashed : Minus
  return <span className={`wr-task-icon is-${status}`} title={TASK_LABEL[status]} aria-label={TASK_LABEL[status]}><Icon size={13} strokeWidth={2.6} aria-hidden="true" /></span>
}

export default function WeeklyReview() {
  const { isAdmin, impersonatedUserId } = useAdminStore()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [adminId, setAdminId] = useState<string | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const userId = params.get('user') || impersonatedUserId || ''
  const weekStart = /^\d{4}-\d{2}-\d{2}$/.test(params.get('week') || '') ? localDayKey(mondayOf(new Date(`${params.get('week')}T12:00:00`))) : defaultWeek()
  const [loaded, setLoaded] = useState<{ key: string; data: ReviewData; context: unknown } | null>(null)
  const [problem, setProblem] = useState('')
  const [notes, setNotes] = useState<Record<string, NoteState>>({})
  const [answer, setAnswer] = useState('')
  const [copied, setCopied] = useState('')
  const noteTimers = useRef<Record<string, number>>({})

  const update = (next: { user?: string; week?: string }) => setParams(previous => {
    const p = new URLSearchParams(previous)
    if (next.user !== undefined) p.set('user', next.user)
    if (next.week !== undefined) p.set('week', next.week)
    return p
  })

  useEffect(() => { if (!isAdmin) navigate('/') }, [isAdmin, navigate])
  useEffect(() => {
    if (!isAdmin) return
    void getCurrentUser().then(({ data: { user } }) => setAdminId(user?.id ?? null))
    void supabase.from('profiles').select('id,display_name,email,role').order('display_name').then(({ data }) => setProfiles((data || []) as Profile[]))
  }, [isAdmin])
  // Kişi seçilmemişse admin olmayan ilk kişi açılır.
  useEffect(() => {
    if (userId || !profiles.length) return
    const first = profiles.find(p => p.role !== 'admin') || profiles[0]
    update({ user: first.id })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profiles, userId])

  const key = `${userId}|${weekStart}`
  const load = useCallback(async () => {
    if (!userId) return
    try {
      const [data, context] = await Promise.all([
        readWeeklyReviewData(userId, weekStart),
        readPlannerContext(userId, addDays(weekStart, 7)).then(promptContext, () => null),
      ])
      setLoaded({ key: `${userId}|${weekStart}`, data, context }); setProblem('')
      setNotes(Object.fromEntries(data.notes.map(n => [n.day, { text: n.note, saved: n.note, state: 'idle' as const }])))
    } catch (error) { setProblem((error as Error).message) }
  }, [userId, weekStart])
  useEffect(() => { void load() }, [load])

  const current = loaded?.key === key ? loaded : null
  const review = useMemo(() => current ? buildWeeklyReview({
    ...current.data, notes: Object.entries(notes).map(([day, n]) => ({ day, note: n.text })),
  }, weekStart) : null, [current, notes, weekStart])
  const exportJson = useMemo(() => review ? buildReviewExport(review, current?.context) : null, [review, current])
  const prompt = useMemo(() => review && exportJson ? fillReviewPrompt(DEFAULT_REVIEW_PROMPT, review, exportJson) : '', [review, exportJson])
  const extracted = useMemo(() => answer.trim() ? extractPlanJson(answer) : null, [answer])
  const person = profiles.find(p => p.id === userId)

  const saveNote = useCallback(async (day: string) => {
    const note = notes[day]
    if (!note || !adminId || !userId || note.text.trim() === note.saved.trim()) return
    setNotes(prev => ({ ...prev, [day]: { ...prev[day], state: 'saving' } }))
    try {
      await saveReviewNote(adminId, userId, day, note.text)
      setNotes(prev => ({ ...prev, [day]: { ...prev[day], saved: note.text, state: 'saved' } }))
    } catch (error) {
      setNotes(prev => ({ ...prev, [day]: { ...prev[day], state: 'error' } })); setProblem((error as Error).message)
    }
  }, [notes, adminId, userId])
  const editNote = (day: string, text: string) => {
    setNotes(prev => ({ ...prev, [day]: { saved: prev[day]?.saved ?? '', text, state: 'idle' } }))
    window.clearTimeout(noteTimers.current[day])
  }
  // Yazmayı bırakınca kaydeder.
  useEffect(() => {
    for (const [day, note] of Object.entries(notes)) {
      if (note.state !== 'idle' || note.text.trim() === note.saved.trim()) continue
      window.clearTimeout(noteTimers.current[day])
      noteTimers.current[day] = window.setTimeout(() => { void saveNote(day) }, 1200)
    }
  }, [notes, saveNote])
  useEffect(() => () => { Object.values(noteTimers.current).forEach(id => window.clearTimeout(id)) }, [])

  const copy = async (label: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(label); window.setTimeout(() => setCopied(c => c === label ? '' : c), 2200) }
    catch { setProblem('Panoya kopyalanamadı; tarayıcı izin vermedi.') }
  }
  const download = () => {
    if (!exportJson) return
    const blob = new Blob([JSON.stringify(exportJson, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob), a = document.createElement('a')
    const name = (person?.display_name || 'kisi').toLocaleLowerCase('tr-TR').replace(/[^a-z0-9çğıöşü]+/gi, '-')
    a.href = url; a.download = `haftalik-degerlendirme-${name}-${weekStart}.json`; a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const openInImport = () => {
    if (!extracted || !review) return
    navigate(`/weekly-import?user=${encodeURIComponent(userId)}`, { state: { draft: extracted, week: review.nextWeekStart } })
  }
  const scrollToDay = (date: string) => document.getElementById(`wr-day-${date}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const t = review?.totals
  return (
    <div className="weekly-plan wr-page">
      <header className="plan-header">
        <div>
          <p className="plan-eyebrow">YALNIZCA ADMİN</p>
          <h1>Haftalık Değerlendirme</h1>
          <p>Kişinin haftasını gün gün gör, her güne yorum yaz, sonra özel plan PDF’iyle birlikte Claude’a gönderip gelecek haftanın programını çıkar.</p>
        </div>
      </header>

      <section className="admin-tool-person" aria-label="Kişi seçimi">
        <label>Kişi
          <select aria-label="Kişi" value={userId} onChange={event => update({ user: event.target.value })}>
            {!userId && <option value="">Seçin</option>}
            {profiles.map(profile => <option key={profile.id} value={profile.id}>{profileNameLabel(profile.display_name, profile.email)}{profile.id === adminId ? ' · ben' : ''}</option>)}
          </select>
        </label>
      </section>

      <section className="plan-week-picker" aria-label="Hafta seçimi">
        <button type="button" onClick={() => update({ week: addDays(weekStart, -7) })} aria-label="Önceki hafta"><ChevronLeft size={18} /></button>
        <div><span>DEĞERLENDİRİLEN HAFTA</span><strong>{formatTR(weekStart)} — {formatTR(addDays(weekStart, 6))}</strong></div>
        <button type="button" onClick={() => update({ week: addDays(weekStart, 7) })} aria-label="Sonraki hafta"><ChevronRight size={18} /></button>
      </section>

      {problem && <p className="admin-tool-message is-error" role="alert">{problem}</p>}
      {!review && !problem && <p className="admin-tool-hint" role="status">{userId ? 'Hafta yükleniyor…' : 'Bir kişi seçin.'}</p>}

      {review && t && <>
        <section className="wr-totals" aria-label="Hafta özeti">
          <div className="wr-total is-primary"><span>Toplam çalışma</span><strong>{minutesLabel(t.minutes)}</strong><small>{t.studyDays} / {t.elapsedDays} gün çalıştı{t.extraMinutes > 0 ? ` · ${minutesLabel(t.extraMinutes)} plan dışı` : ''}</small></div>
          <div className="wr-total"><span>Gün ortalaması</span><strong>{minutesLabel(t.avgPerStudyDay)}</strong><small>çalıştığı günlerde</small></div>
          <div className="wr-total"><span>Video</span><strong>{t.videosWatched}<em>/{t.videosPlanned}</em></strong><small>izlenen / planlanan{t.weekOpen ? ' · bugüne kadar' : ''}</small></div>
          <div className="wr-total"><span>Soru</span><strong>{t.questionSolved}<em>/{t.questionTarget}</em></strong><small>hedeften çözülen · haftada {t.solvedInWeek} girildi</small></div>
          <div className={`wr-total ${t.completion == null ? '' : t.completion >= 0.8 ? 'is-good' : t.completion >= 0.5 ? 'is-mid' : 'is-low'}`}><span>Plan uyumu</span><strong>{pct(t.completion)}</strong><small>{t.tasksDone} / {t.tasksTotal} görev{t.weekOpen ? ' · bugüne kadar' : ''}</small></div>
        </section>

        <nav className="wr-strip" aria-label="Günler">
          {review.days.map((day, index) => {
            const max = Math.max(60, ...review.days.map(d => Math.max(d.minutes, d.plannedMinutes)))
            return <button key={day.date} type="button" className={`wr-strip-day is-${day.status}`} onClick={() => scrollToDay(day.date)}>
              <span>{SHORT_DAYS[index]}</span><b>{formatTR(day.date, { day: 'numeric' })}</b>
              <i aria-hidden="true"><em style={{ height: `${Math.min(100, (day.minutes / max) * 100)}%` }} />{day.plannedMinutes > 0 && <u style={{ bottom: `${Math.min(100, (day.plannedMinutes / max) * 100)}%` }} />}</i>
              <small>{day.minutes ? minutesLabel(day.minutes) : '—'}</small>
              {day.note && <MessageSquareText size={12} className="wr-strip-note" aria-label="Yorum var" />}
            </button>
          })}
        </nav>

        <div className="wr-layout">
          <div className="wr-days">
            {review.days.map(day => <DayCard key={day.date} day={day} note={notes[day.date]} onNote={text => editNote(day.date, text)} onBlur={() => void saveNote(day.date)} />)}
            {review.weeklyQuestions.length > 0 && <section className="plan-card wr-card">
              <div className="plan-card-head"><h2>Haftalık soru hedefleri</h2><BookOpenCheck size={18} /></div>
              <ul className="wr-tasks wr-pad">{review.weeklyQuestions.map(q => <li key={q.id}><StatusIcon status={q.status} />
                <span><b>{q.subject}</b>{q.topic && ` · ${q.topic}`}{q.source && <small>{q.source}</small>}</span>
                <strong>{q.solved}/{q.target}</strong></li>)}</ul>
            </section>}
          </div>

          <aside className="wr-side">
            <GapsCard review={review} onDay={scrollToDay} />
            <ExamTimesCard review={review} />
            <section className="plan-card wr-card">
              <div className="plan-card-head"><h2>Sistem önerileri</h2><Sparkles size={18} /></div>
              <ul className="wr-suggestions">{review.suggestions.map(s => <Suggestion key={s.id} s={s} />)}</ul>
            </section>

            <section className="plan-card wr-card">
              <div className="plan-card-head"><h2>Devredenler</h2><ListChecks size={18} /></div>
              {review.carry.videos.length + review.carry.questions.length === 0 ? <p className="admin-tool-hint wr-pad">Biten günlerden devreden iş yok.</p> :
                <ul className="wr-tasks wr-pad">
                  {review.carry.videos.map((v, i) => <li key={`v${i}`}><Video size={14} className="wr-kind" /><span><b>{v.subject}</b><small>{v.resource} · {formatTR(v.date, { weekday: 'short', day: 'numeric' })}</small></span><strong>{v.remaining} video</strong></li>)}
                  {review.carry.questions.map((q, i) => <li key={`q${i}`}><BookOpenCheck size={14} className="wr-kind is-question" /><span><b>{q.subject}</b><small>{[q.topic, q.source, q.period === 'week' ? 'Haftalık' : formatTR(q.date, { weekday: 'short', day: 'numeric' })].filter(Boolean).join(' · ')}</small></span><strong>{q.remaining} soru</strong></li>)}
                </ul>}
            </section>

            <section className="plan-card wr-card">
              <div className="plan-card-head"><h2>Ders bazında</h2><CalendarDays size={18} /></div>
              <div className="wr-table-wrap"><table className="wr-table">
                <thead><tr><th>Ders</th><th>Süre</th><th>Video</th><th>Soru</th><th>Uyum</th></tr></thead>
                <tbody>{review.subjects.map(s => <tr key={s.id}>
                  <th scope="row">{s.name}{s.exam && <small>{s.exam}</small>}</th>
                  <td>{s.minutes ? minutesLabel(s.minutes) : '—'}{s.studyDays > 0 && <small>{s.studyDays} gün</small>}</td>
                  <td>{s.videosPlanned ? `${s.videosWatched}/${s.videosPlanned}` : '—'}</td>
                  <td>{s.questionTarget ? `${s.questionSolved}/${s.questionTarget}` : '—'}{s.accuracy != null && <small>doğru {pct(s.accuracy)}</small>}</td>
                  <td className={s.completion == null ? '' : s.completion >= 0.8 ? 'is-good' : s.completion >= 0.5 ? 'is-mid' : 'is-low'}>{pct(s.completion)}</td>
                </tr>)}</tbody>
              </table></div>
            </section>
          </aside>
        </div>

        <section className="plan-card wr-card wr-claude" aria-labelledby="wr-claude-title">
          <div className="plan-card-head"><h2 id="wr-claude-title">Claude ile gelecek haftayı çıkar</h2><Bot size={18} /></div>
          <ol className="wr-steps">
            <li>
              <h3>Paketi kopyala</h3>
              <p>Prompt, haftanın gün gün dökümünü, yorumlarını, devredenleri, sistem önerilerini ve kaynaklarda kalanları içerir.</p>
              <div className="admin-tool-toolbar">
                <button type="button" className="is-primary" onClick={() => void copy('prompt', prompt)}><ClipboardCopy size={15} />{copied === 'prompt' ? 'Kopyalandı' : 'Prompt + JSON’u kopyala'}</button>
                <button type="button" onClick={() => exportJson && void copy('json', JSON.stringify(exportJson, null, 2))}><ClipboardCopy size={15} />{copied === 'json' ? 'Kopyalandı' : 'Yalnızca JSON'}</button>
                <button type="button" onClick={download}><Download size={15} />JSON indir</button>
              </div>
              <details className="wr-preview"><summary>Prompt’u gör</summary><pre>{prompt}</pre></details>
            </li>
            <li>
              <h3>Claude’a özel plan PDF’iyle gönder</h3>
              <p>Yeni bir sohbette kopyaladığını yapıştır ve kişinin güncel özel plan PDF’ini ekle. Claude önce değerlendirip sana soru soracak; konuşup onay verince güncel plan metnini ve sisteme yüklenecek JSON’u verecek.</p>
            </li>
            <li>
              <h3>Claude’un planını sisteme aktar</h3>
              <p>Claude’un son yanıtını olduğu gibi yapıştır; içindeki plan JSON’u otomatik bulunur.</p>
              <textarea rows={6} value={answer} onChange={event => setAnswer(event.target.value)} placeholder="Claude’un yanıtı ya da ```json … ``` bloğu" aria-label="Claude’un yanıtı" />
              {answer.trim() && <p className={`admin-tool-message ${extracted ? 'is-ok' : 'is-error'}`} role="status">
                {extracted ? `Plan bulundu: ${(() => { try { const p = JSON.parse(extracted); return `${p.week_start} haftası · ${p.videos?.length || 0} video · ${p.questions?.length || 0} soru satırı` } catch { return '' } })()}` : 'Yanıtta ExamTracker plan JSON’u bulunamadı.'}
              </p>}
              <div className="admin-tool-toolbar">
                <button type="button" className="is-primary" disabled={!extracted} onClick={openInImport}><ArrowRight size={15} />Haftalık Plan Yükle’de kontrol et</button>
              </div>
            </li>
          </ol>
        </section>
      </>}
    </div>
  )
}

/** Finished days with nothing done, and everything done outside the plan, in one list. */
function GapsCard({ review, onDay }: { review: ReviewModel; onDay: (date: string) => void }) {
  const byDate = new Map(review.days.map(day => [day.date, day]))
  const empty = review.totals.emptyDays.map(date => byDate.get(date)!)
  const extras = review.days.filter(day => day.sessions.some(s => s.extra) || day.extraSolves.length)
  const dayLink = (date: string, name: string) => <button type="button" className="wr-day-link" onClick={() => onDay(date)}>{name} <small>{formatTR(date, { day: 'numeric', month: 'short' })}</small></button>
  return <section className="plan-card wr-card" aria-labelledby="wr-gaps">
    <div className="plan-card-head"><h2 id="wr-gaps">Boş günler ve ekstralar</h2><CalendarDays size={18} /></div>
    <div className="wr-pad wr-gaps">
      <h3>Hiçbir şey yapılmayan günler <span>{empty.length}</span></h3>
      {empty.length ? <ul>{empty.map(day => <li key={day.date}>{dayLink(day.date, day.name)}
        <span>{day.tasksTotal ? `${day.tasksTotal} planlı görev yapılmadı` : day.plannedMinutes ? `≈${minutesLabel(day.plannedMinutes)} plan vardı` : 'Plan da yoktu'}</span></li>)}</ul>
        : <p className="wr-none">{review.totals.elapsedDays ? 'Biten her gün bir şey yapılmış.' : 'Henüz biten gün yok.'}</p>}
      <h3>Plan dışı yapılanlar {review.totals.extraMinutes > 0 && <span>{minutesLabel(review.totals.extraMinutes)}</span>}</h3>
      {extras.length ? <ul>{extras.map(day => <li key={day.date}>{dayLink(day.date, day.name)}
        <span>{[
          ...day.sessions.filter(s => s.extra).map(s => `${s.subject}${s.resource ? ` (${s.resource})` : ''} ${minutesLabel(s.minutes)}`),
          ...day.extraSolves.map(x => `+${x.solved} soru ${x.subject}${x.topic ? ` (${x.topic})` : ''}`),
        ].join(' · ')}</span></li>)}</ul>
        : <p className="wr-none">Plan dışı çalışma yok.</p>}
    </div>
  </section>
}

/** Total study time per exam (e.g. YDS), with each resource's share. */
function ExamTimesCard({ review }: { review: ReviewModel }) {
  return <section className="plan-card wr-card" aria-labelledby="wr-exam-times">
    <div className="plan-card-head"><h2 id="wr-exam-times">Sınav ve kaynak bazında süre</h2><GraduationCap size={18} /></div>
    {review.examTimes.length ? <div className="wr-pad wr-exam-times">{review.examTimes.map(group => <details key={group.exam} open>
      <summary><b>{group.exam}</b><span>{group.studyDays} gün</span><strong>{minutesLabel(group.minutes)}</strong></summary>
      <ul>{group.resources.map(row => <li key={`${row.subject}|${row.resource}`}>
        <span><b>{row.resource || 'Kaynak seçilmeden'}</b><small>{row.subject} · {row.sessions} oturum</small></span>
        <strong>{minutesLabel(row.minutes)}</strong>
        <i aria-hidden="true"><em style={{ width: `${group.minutes ? Math.round(row.minutes / group.minutes * 100) : 0}%` }} /></i>
      </li>)}</ul>
    </details>)}</div> : <p className="admin-tool-hint wr-pad">Bu hafta çalışma kaydı yok.</p>}
  </section>
}

function Suggestion({ s }: { s: ReviewSuggestion }) {
  const Icon = TONE_ICON[s.tone]
  return <li className={`wr-suggestion is-${s.tone}`}><Icon size={16} aria-hidden="true" /><div><b>{s.title}</b><p>{s.text}</p></div></li>
}

function DayCard({ day, note, onNote, onBlur }: { day: DayReview; note?: NoteState; onNote: (text: string) => void; onBlur: () => void }) {
  const empty = !day.sessions.length && !day.videos.length && !day.questions.length && !day.extraSolves.length
  const noteState = note?.state === 'saving' ? 'Kaydediliyor…' : note?.state === 'saved' ? 'Kaydedildi' : note?.state === 'error' ? 'Kaydedilemedi' : note && note.text.trim() !== note.saved.trim() ? 'Kaydedilecek' : ''
  return <section id={`wr-day-${day.date}`} className={`plan-card wr-card wr-day is-${day.status}`} aria-label={`${day.name} ${day.date}`}>
    <header className="wr-day-head">
      <div><h2>{day.name}</h2><span>{formatTR(day.date)}</span></div>
      <span className={`wr-badge is-${day.status}`}>{DAY_LABEL[day.status]}</span>
      <div className="wr-day-time"><Clock3 size={14} aria-hidden="true" /><strong>{day.minutes ? minutesLabel(day.minutes) : '0 dk'}</strong>{day.extraMinutes > 0 && <small className="wr-extra-time">{minutesLabel(day.extraMinutes)} plan dışı</small>}{day.plannedMinutes > 0 && <small>/ ≈{minutesLabel(day.plannedMinutes)} plan</small>}</div>
    </header>
    {empty ? <p className="admin-tool-hint wr-pad">{day.future ? 'Bu gün henüz gelmedi; plan yok.' : 'Bu gün için plan ya da çalışma kaydı yok.'}</p> :
      <div className="wr-day-body">
        <div className="wr-col">
          <h3><Clock3 size={14} />Çalışma</h3>
          {day.sessions.length ? <ul className="wr-sessions">{day.sessions.map(s => <li key={`${s.subjectId}|${s.resource}`}>
            <span><b>{s.subject}</b>{s.extra && <em className="wr-tag-extra">plan dışı</em>}{s.resource && <small>{s.resource}</small>}</span><strong>{minutesLabel(s.minutes)}</strong>
          </li>)}</ul> : <p className="wr-none">Kayıt yok</p>}
        </div>
        <div className="wr-col">
          <h3><Video size={14} />Videolar</h3>
          {day.videos.length ? <ul className="wr-tasks">{day.videos.map(v => <li key={v.id}><StatusIcon status={v.status} />
            <span><b>{v.subject}</b><small>{v.resource}{v.late ? ' · geç tamamlandı' : ''}</small></span><strong>{v.watched}/{v.planned}</strong>
          </li>)}</ul> : <p className="wr-none">Plan yok</p>}
        </div>
        <div className="wr-col">
          <h3><BookOpenCheck size={14} />Sorular</h3>
          {day.questions.length ? <ul className="wr-tasks">{day.questions.map(q => <li key={q.id}><StatusIcon status={q.status} />
            <span><b>{q.subject}</b><small>{[q.topic, q.source, q.correct != null ? `${q.correct} D · ${q.wrong} Y` : null].filter(Boolean).join(' · ')}</small></span><strong>{q.solved}/{q.target}</strong>
          </li>)}</ul> : <p className="wr-none">Plan yok</p>}
          {day.extraSolves.length > 0 && <ul className="wr-extra">{day.extraSolves.map((x, i) => <li key={i}>+{x.solved} soru · {x.subject}{x.topic ? ` (${x.topic})` : ''} <small>{formatTR(x.planDate, { weekday: 'short', day: 'numeric' })} hedefine</small></li>)}</ul>}
        </div>
      </div>}
    <label className="wr-note">
      <span><MessageSquareText size={14} />Koç yorumu{noteState && <em className={note?.state === 'error' ? 'is-error' : ''}>{noteState}</em>}</span>
      <textarea rows={2} value={note?.text ?? ''} onChange={event => onNote(event.target.value)} onBlur={onBlur} placeholder="Bu gün için notun: neden aksadı, ne konuştunuz, gelecek hafta neye dikkat…" />
    </label>
  </section>
}
