import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import Swal from 'sweetalert2'
import {
  AlertTriangle, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCopy, FileJson, History, Info,
  ListChecks, Minus, Plus, RotateCcw, Save, Sparkles, Trash2, UploadCloud, Video, Wand2,
} from 'lucide-react'
import { supabase, getCurrentUser } from '../lib/supabase'
import { useAdminStore } from '../lib/adminStore'
import { localDayKey, mondayOf } from '../lib/statsPeriod'
import { profileNameLabel } from '../lib/profileName'
import {
  DEFAULT_PLANNER_PROMPT, PLAN_SCHEMA_EXAMPLE, QUESTION_TARGET_RANGE, VIDEO_COUNT_RANGE, addDays, addPlanRow, adjustPlanAmount, buildSuggestedPlan, dayName, fillPrompt, levelOptions, minutesLabel,
  parseWeeklyPlan, promptContext, remainingBySubject, removePlanRow, weeklyInsights,
} from '../lib/weeklyPlanner'
import type { Insight, PlanLevel, PlannerContext, WeeklyPlanJson } from '../lib/weeklyPlanner'
import {
  readImportHistory, readPlannerContext, readPlannerPrompt, runImport, savePlannerPrompt, updateQuestionSource, weeklyPlanError,
} from '../lib/weeklyPlanData'
import type { ImportHistoryRow, ImportSummary } from '../lib/weeklyPlanData'
import exampleJson from '../../docs/weekly-plan.example.json?raw'
import './Plan.css'
import './Admin.css'
import './AdminTools.css'
import './WeeklyPlanImport.css'

interface Profile { id: string; display_name: string | null; email: string | null; role: string | null }
type Tab = 'json' | 'auto' | 'prompt'

const formatTR = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
interface StepperProps { value: number; unit: string; label: string; min: number; max: number; disabled?: boolean; onStep: (direction: 1 | -1) => void }
/** Lets the admin nudge an imported amount before saving; the saved plan uses the adjusted value. */
function AmountStepper({ value, unit, label, min, max, disabled, onStep }: StepperProps) {
  return <span className="wpi-stepper" role="group" aria-label={label}>
    <button type="button" aria-label={`${label}: azalt`} disabled={disabled || value <= min} onClick={() => onStep(-1)}><Minus size={14} aria-hidden="true" /></button>
    <output>{value} {unit}</output>
    <button type="button" aria-label={`${label}: artır`} disabled={disabled || value >= max} onClick={() => onStep(1)}><Plus size={14} aria-hidden="true" /></button>
  </span>
}

const escapeHTML = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!))
type NewRow = { kind: 'video'; value: { date: string; subject: string; exam?: string; resource: string; count: number } } | { kind: 'question'; value: { date: string; period: 'day' | 'week'; subject: string; exam?: string; target: number; topic?: string } }

/** Asks what to add to one day (or to the week's general targets) of the preview. */
async function askNewRow(ctx: PlannerContext, date: string, period: 'day' | 'week', title: string): Promise<NewRow | null> {
  const subjects = [...ctx.subjects].sort((a, b) => a.name.localeCompare(b.name, 'tr'))
  if (!subjects.length) { await Swal.fire('Ders yok', 'Bu kişinin henüz dersi yok.', 'info'); return null }
  const subjectOptions = subjects.map(subject => `<option value="${subject.id}">${escapeHTML(subject.name)}${subject.exam ? ` · ${escapeHTML(subject.exam)}` : ''}</option>`).join('')
  const result = await Swal.fire({
    title, confirmButtonText: 'Ekle', cancelButtonText: 'Vazgeç', showCancelButton: true, confirmButtonColor: '#4269a8', focusConfirm: false,
    html: `<div class="wpi-add-form">
      ${period === 'day' ? '<label>Tür<select id="wpi-add-kind"><option value="question">Soru hedefi</option><option value="video">Video</option></select></label>' : ''}
      <label>Ders<select id="wpi-add-subject">${subjectOptions}</select></label>
      <label id="wpi-add-resource-row" hidden>Video kaynağı<select id="wpi-add-resource"></select></label>
      <label><span id="wpi-add-amount-label">Soru sayısı</span><input id="wpi-add-amount" type="number" min="1" inputmode="numeric" value="20"></label>
      <label id="wpi-add-topic-row">Konu (isteğe bağlı)<input id="wpi-add-topic" type="text" maxlength="200"></label>
    </div>`,
    didOpen: popup => {
      const kind = popup.querySelector<HTMLSelectElement>('#wpi-add-kind'), subject = popup.querySelector<HTMLSelectElement>('#wpi-add-subject')!
      const resource = popup.querySelector<HTMLSelectElement>('#wpi-add-resource')!, amount = popup.querySelector<HTMLInputElement>('#wpi-add-amount')!
      const sync = () => {
        const video = kind?.value === 'video'
        popup.querySelector<HTMLElement>('#wpi-add-resource-row')!.hidden = !video
        popup.querySelector<HTMLElement>('#wpi-add-topic-row')!.hidden = video
        popup.querySelector<HTMLElement>('#wpi-add-amount-label')!.textContent = video ? 'Video sayısı' : 'Soru sayısı'
        if (video) {
          const options = ctx.video_resources.filter(row => row.subject_id === subject.value)
          resource.innerHTML = options.length ? options.map(row => `<option>${escapeHTML(row.name)}</option>`).join('') : '<option value="">Bu derste video kaynağı yok</option>'
        }
      }
      kind?.addEventListener('change', () => { amount.value = kind.value === 'video' ? '1' : '20'; sync() })
      subject.addEventListener('change', sync); sync()
    },
    preConfirm: () => {
      const popup = Swal.getPopup()!
      const video = popup.querySelector<HTMLSelectElement>('#wpi-add-kind')?.value === 'video'
      const subject = subjects.find(row => row.id === popup.querySelector<HTMLSelectElement>('#wpi-add-subject')!.value)
      const amount = Math.round(Number(popup.querySelector<HTMLInputElement>('#wpi-add-amount')!.value))
      if (!subject) { Swal.showValidationMessage('Bir ders seç.'); return false }
      if (!Number.isFinite(amount) || amount < 1) { Swal.showValidationMessage('Sayı en az 1 olmalı.'); return false }
      const exam = subject.exam || undefined
      if (video) {
        const resource = popup.querySelector<HTMLSelectElement>('#wpi-add-resource')!.value
        if (!resource) { Swal.showValidationMessage('Bu derste video kaynağı yok; önce Video planında kaynak ekle.'); return false }
        return { kind: 'video', value: { date, subject: subject.name, exam, resource, count: Math.min(VIDEO_COUNT_RANGE.max, amount) } } satisfies NewRow
      }
      const topic = popup.querySelector<HTMLInputElement>('#wpi-add-topic')!.value.trim()
      return { kind: 'question', value: { date, period, subject: subject.name, exam, target: Math.min(QUESTION_TARGET_RANGE.max, amount), ...(topic ? { topic } : {}) } } satisfies NewRow
    },
  })
  return result.isConfirmed ? result.value as NewRow : null
}

const toneIcon = (tone: Insight['tone']) => tone === 'warn' ? <AlertTriangle size={15} /> : tone === 'good' ? <CheckCircle2 size={15} /> : <Info size={15} />

export default function WeeklyPlanImport() {
  const { isAdmin, impersonatedUserId } = useAdminStore()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const [handoff] = useState(() => {
    const state = location.state as { draft?: string; week?: string } | null
    return state?.draft ? { draft: state.draft, week: state.week && /^\d{4}-\d{2}-\d{2}$/.test(state.week) ? state.week : null } : null
  })
  const [adminId, setAdminId] = useState<string | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const userId = params.get('user') || impersonatedUserId || adminId || ''
  const [monday, setMonday] = useState(() => handoff?.week || localDayKey(mondayOf(new Date(Date.now() + 4 * 86_400_000))))
  const [ctx, setCtx] = useState<PlannerContext | null>(null)
  const [problem, setProblem] = useState('')
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState<Tab>(handoff ? 'json' : 'auto')
  const [level, setLevel] = useState<PlanLevel>('i+1')
  const [studyDays, setStudyDays] = useState(6)
  const [videoShare, setVideoShare] = useState(50)
  const [draft, setDraft] = useState(handoff?.draft || '')
  const [origin, setOrigin] = useState<'json' | 'suggested'>('json')
  const [autoNotes, setAutoNotes] = useState<Insight[]>([])
  const [checked, setChecked] = useState<{ key: string; summary: ImportSummary } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [prompt, setPrompt] = useState(DEFAULT_PLANNER_PROMPT)
  const [promptSaved, setPromptSaved] = useState(DEFAULT_PLANNER_PROMPT)
  const [history, setHistory] = useState<ImportHistoryRow[]>([])
  const [adjusted, setAdjusted] = useState(false)
  const [savedWeek, setSavedWeek] = useState<{ userId: string; week: string } | null>(null)
  const recheckTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(recheckTimer.current), [])

  useEffect(() => { if (!isAdmin) navigate('/') }, [isAdmin, navigate])
  // Haftalık Değerlendirme'den gelen Claude planı JSON alanına yazılır; geçmişte tekrar uygulanmasın diye state temizlenir.
  useEffect(() => { if (handoff?.draft) navigate(`${location.pathname}${location.search}`, { replace: true, state: null }) }, [handoff, location.pathname, location.search, navigate])
  useEffect(() => {
    if (!isAdmin) return
    void getCurrentUser().then(({ data: { user } }) => {
      const id = user?.id ?? null
      setAdminId(id)
      if (id) void readPlannerPrompt(id).then(saved => { if (saved) { setPrompt(saved); setPromptSaved(saved) } }, () => { /* tablo yoksa varsayılan */ })
    })
    void supabase.from('profiles').select('id,display_name,email,role').order('display_name').then(({ data }) => setProfiles((data || []) as Profile[]))
  }, [isAdmin])

  const load = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    try {
      const [context, imports] = await Promise.all([readPlannerContext(userId, monday), readImportHistory(userId).catch(() => [])])
      setCtx(context); setHistory(imports); setProblem('')
    } catch (error) { setCtx(null); setProblem(weeklyPlanError(error)) }
    finally { setLoading(false) }
  }, [userId, monday])
  useEffect(() => { void load() }, [load])

  // Önizleme yalnızca kontrol edilen kişi ve JSON için geçerli; JSON değişince kendiliğinden düşer.
  const previewKey = `${userId}|${draft}`
  const preview = checked?.key === previewKey ? checked.summary : null
  const setPreview = (summary: ImportSummary | null) => setChecked(summary ? { key: previewKey, summary } : null)
  const options = useMemo(() => ctx ? levelOptions(ctx) : [], [ctx])
  const insights = useMemo(() => ctx ? weeklyInsights(ctx) : [], [ctx])
  const parsed = useMemo(() => draft.trim() ? parseWeeklyPlan(draft) : { plan: null, error: null }, [draft])
  const remaining = useMemo(() => ctx ? remainingBySubject(ctx, parsed.plan) : [], [ctx, parsed.plan])
  const selectedOption = options.find(o => o.level === level)
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday])
  const weekMismatch = parsed.plan && parsed.plan.week_start !== monday

  const filledPrompt = useMemo(() => !ctx ? '' : fillPrompt(prompt, {
    WEEK_START: monday, LEVEL: level, DAILY_MINUTES: selectedOption?.minutes ?? 0, STUDY_DAYS: studyDays,
    SUGGESTIONS: insights.map(i => `- ${i.text}`).join('\n') || '-',
    CONTEXT_JSON: JSON.stringify(promptContext(ctx), null, 2),
    SCHEMA_EXAMPLE: JSON.stringify({ ...PLAN_SCHEMA_EXAMPLE, week_start: monday, level, daily_minutes: selectedOption?.minutes, study_days: studyDays }, null, 2),
  }), [ctx, prompt, monday, level, selectedOption, studyDays, insights])

  const suggest = () => {
    if (!ctx) return
    const { plan, notes } = buildSuggestedPlan(ctx, { level, studyDays, videoShare: videoShare / 100 })
    setDraft(JSON.stringify(plan, null, 2)); setOrigin('suggested'); setAutoNotes(notes); setMessage(null)
  }

  const check = async () => {
    if (!parsed.plan || !userId) return
    setBusy(true); setMessage(null)
    try { setPreview(await runImport(userId, parsed.plan, 'add', origin, true)); setAdjusted(false) }
    catch (error) { setMessage({ tone: 'error', text: weeklyPlanError(error) }) }
    finally { setBusy(false) }
  }

  // +/− keeps the preview open: counts update at once, then a quiet dry run refreshes warnings for the new amounts.
  const adjust = (kind: 'video' | 'question', index: number, direction: 1 | -1) => {
    if (!parsed.plan || !preview || busy) return
    const next = adjustPlanAmount(parsed.plan, kind, index, direction)
    if (!next) return
    const nextDraft = JSON.stringify(next, null, 2)
    const amount = kind === 'video' ? next.videos![index].count : next.questions![index].target
    const videos = kind === 'video' ? preview.videos.map(row => row.index === index ? { ...row, count: amount } : row) : preview.videos
    const questions = kind === 'question' ? preview.questions.map(row => row.index === index ? { ...row, target: amount } : row) : preview.questions
    const summary = { ...preview, videos, questions, totals: { videos: videos.reduce((sum, row) => sum + row.count, 0), questions: questions.reduce((sum, row) => sum + row.target, 0) } }
    const key = `${userId}|${nextDraft}`
    setDraft(nextDraft); setChecked({ key, summary }); setAdjusted(true); setMessage(null)
    window.clearTimeout(recheckTimer.current)
    recheckTimer.current = window.setTimeout(() => {
      void runImport(userId, next, 'add', origin, true)
        .then(fresh => setChecked(current => current?.key === key ? { key, summary: fresh } : current))
        .catch(() => { /* the count change is shown already; Kaydet validates again on the server */ })
    }, 500)
  }

  // Removing or adding a row changes the row numbers, so the preview is checked again on the server.
  const replan = async (next: WeeklyPlanJson) => {
    if (!userId) return
    window.clearTimeout(recheckTimer.current)
    const nextDraft = JSON.stringify(next, null, 2), key = `${userId}|${nextDraft}`
    setDraft(nextDraft); setAdjusted(true); setMessage(null); setBusy(true)
    try { const fresh = await runImport(userId, next, 'add', origin, true); setChecked({ key, summary: fresh }) }
    catch (error) { setMessage({ tone: 'error', text: weeklyPlanError(error) }) }
    finally { setBusy(false) }
  }
  const removeRow = (kind: 'video' | 'question', index: number) => {
    if (!parsed.plan || busy) return
    const next = removePlanRow(parsed.plan, kind, index)
    if (next) void replan(next)
  }
  const addRow = async (date: string, period: 'day' | 'week', title: string) => {
    if (!parsed.plan || !ctx || busy) return
    const row = await askNewRow(ctx, date, period, title)
    if (row) void replan(addPlanRow(parsed.plan, row))
  }

  const apply = async (mode: 'add' | 'replace') => {
    if (!parsed.plan || !userId || !preview?.ok) return
    if (mode === 'replace') {
      const confirm = await Swal.fire({
        icon: 'warning', title: 'Haftanın planı değiştirilsin mi?',
        text: 'Bu haftadaki hiç izlenmemiş videolar silinir ve çözüm kaydı olmayan soru hedefleri arşivlenir. İzlenen videolar ve çözülen sorular korunur.',
        showCancelButton: true, confirmButtonText: 'Değiştir', cancelButtonText: 'Vazgeç', confirmButtonColor: '#b6454e',
      })
      if (!confirm.isConfirmed) return
    }
    setBusy(true); setMessage(null)
    try {
      const result = await runImport(userId, parsed.plan, mode, origin, false)
      if (!result.ok) { setPreview(result); setMessage({ tone: 'error', text: 'Plan doğrulanamadı; hiçbir şey kaydedilmedi.' }); return }
      const a = result.applied
      setMessage({ tone: 'ok', text: `Kaydedildi: ${result.totals.videos} video, ${result.totals.questions} soru hedefi.${a?.created_resources ? ` ${a.created_resources} yeni kaynak.` : ''}${mode === 'replace' ? ` ${a?.removed_videos ?? 0} video kaldırıldı, ${a?.archived_questions ?? 0} soru hedefi arşivlendi.` : ''}` })
      setSavedWeek({ userId, week: parsed.plan.week_start })
      setPreview(null); setDraft(''); setAutoNotes([]); setAdjusted(false)
      await load()
    } catch (error) { setMessage({ tone: 'error', text: weeklyPlanError(error) }) }
    finally { setBusy(false) }
  }

  // Weekly question targets live in Soru planı → Planım, at the top; open the saved week for the planned person.
  const openQuestions = ({ userId: owner, week }: { userId: string; week: string }) => {
    // Another person's plan opens in a new tab as that person, the same way the admin panel switches accounts.
    if (owner === (impersonatedUserId || adminId)) navigate(`/questions?week=${week}`)
    else window.open(`/questions?week=${week}&impersonate=${owner}`, '_blank')
  }

  const copyPrompt = async () => {
    try { await navigator.clipboard.writeText(filledPrompt); setMessage({ tone: 'ok', text: 'Prompt bağlamla birlikte kopyalandı. Yanıttaki JSON’u “JSON yapıştır” sekmesine yapıştırın.' }) }
    catch { setMessage({ tone: 'error', text: 'Panoya kopyalanamadı; aşağıdaki önizlemeden elle kopyalayın.' }) }
  }
  const storePrompt = async (value: string | null) => {
    if (!adminId) return
    try {
      await savePlannerPrompt(adminId, value)
      const next = value ?? DEFAULT_PLANNER_PROMPT
      setPrompt(next); setPromptSaved(next)
      setMessage({ tone: 'ok', text: value ? 'Prompt kaydedildi.' : 'Varsayılan prompt geri yüklendi.' })
    } catch (error) { setMessage({ tone: 'error', text: weeklyPlanError(error) }) }
  }

  const editSource = async (id: string, name: string, status: 'active' | 'finished', total: number | null) => {
    const result = await Swal.fire({
      title: name, input: 'number', inputLabel: 'Toplam soru sayısı (boş: değiştirme)', inputValue: total ?? '',
      showDenyButton: true, showCancelButton: true,
      confirmButtonText: 'Kaydet', denyButtonText: status === 'active' ? 'Bitti olarak işaretle' : 'Tekrar aktif et', cancelButtonText: 'Vazgeç',
      confirmButtonColor: '#4269a8', denyButtonColor: status === 'active' ? '#3f8a4f' : '#526a87',
    })
    try {
      if (result.isDenied) await updateQuestionSource(id, { status: status === 'active' ? 'finished' : 'active' })
      else if (result.isConfirmed && result.value !== '') await updateQuestionSource(id, { total: Math.max(0, Math.round(Number(result.value))) })
      else return
      await load()
    } catch (error) { setMessage({ tone: 'error', text: weeklyPlanError(error) }) }
  }

  const planDays = useMemo(() => {
    if (!preview) return []
    return weekDays.map(date => ({
      date,
      videos: preview.videos.filter(v => v.date === date),
      questions: preview.questions.filter(q => q.date === date && q.period === 'day'),
    }))
  }, [preview, weekDays])
  const weekQuestions = preview?.questions.filter(q => q.period === 'week') || []

  return (
    <div className="weekly-plan wpi-page">
      <header className="plan-header">
        <div>
          <p className="plan-eyebrow">YALNIZCA ADMİN</p>
          <h1>Haftalık Plan Yükle</h1>
          <p>Video ve soru planını JSON olarak yükle, ya da önceki haftalara göre i+1 / i+2 / i+3 öneri al. Her ders için ne kaldığı yanında görünür.</p>
        </div>
      </header>

      <section className="admin-tool-person" aria-label="Kişi seçimi">
        <label>Kişi
          <select aria-label="Kişi" value={userId} onChange={event => setParams({ user: event.target.value })}>
            {profiles.map(profile => <option key={profile.id} value={profile.id}>{profileNameLabel(profile.display_name, profile.email)}{profile.id === adminId ? ' · ben' : ''}</option>)}
          </select>
        </label>
      </section>

      <section className="plan-week-picker" aria-label="Hafta seçimi">
        <button type="button" onClick={() => setMonday(addDays(monday, -7))} aria-label="Önceki hafta"><ChevronLeft size={18} /></button>
        <div><span>PLANLANAN HAFTA</span><strong>{formatTR(weekDays[0])} — {formatTR(weekDays[6])}</strong></div>
        <button type="button" onClick={() => setMonday(addDays(monday, 7))} aria-label="Sonraki hafta"><ChevronRight size={18} /></button>
      </section>

      {problem && <p className="admin-tool-message is-error" role="alert">{problem}</p>}
      {message && <p className={`admin-tool-message ${message.tone === 'ok' ? 'is-ok' : 'is-error'}`} role="status">{message.text}
        {message.tone === 'ok' && savedWeek?.userId === userId && <button type="button" className="wpi-open-questions" onClick={() => openQuestions(savedWeek)}>Soru planında gör →</button>}</p>}
      {loading && !ctx && <p className="admin-tool-hint" role="status">Bağlam hazırlanıyor…</p>}

      {ctx && <>
        <section className="wpi-levels" aria-label="Günlük süre seviyesi">
          {options.map(option => (
            <button key={option.level} type="button" className={`wpi-level ${level === option.level ? 'is-active' : ''}`} aria-pressed={level === option.level} onClick={() => setLevel(option.level)}>
              <span className="wpi-level-name">{option.level}</span>
              <strong>{minutesLabel(option.minutes)}<small>/gün</small></strong>
              <span>{option.note} · +%{Math.round(option.increase * 100)}</span>
            </button>
          ))}
          <div className="wpi-level-base">
            <span>Çalışılan gün ortalaması</span>
            <strong>{minutesLabel(Number(ctx.study.avg_minutes_per_studied_day) || 0)}</strong>
            <span>son {ctx.study.window_days} günde {ctx.study.days_studied} gün</span>
          </div>
        </section>

        <div className="wpi-grid">
          <section className="plan-card" aria-labelledby="wpi-insights">
            <div className="plan-card-head"><h2 id="wpi-insights">Önceki haftadan öneriler</h2><Sparkles size={18} /></div>
            <ul className="wpi-insights">
              {insights.map((insight, i) => <li key={i} className={`is-${insight.tone}`}>{toneIcon(insight.tone)}<span>{insight.text}</span></li>)}
            </ul>
          </section>

          <section className="plan-card" aria-labelledby="wpi-remaining">
            <div className="plan-card-head"><h2 id="wpi-remaining">Hangi dersten ne kaldı</h2><ListChecks size={18} /></div>
            <div className="wpi-table-wrap">
              <table className="wpi-table">
                <thead><tr><th>Ders</th><th>Kaynak</th><th>Kalan</th><th>Bu plan</th><th>Plandan sonra</th></tr></thead>
                <tbody>
                  {remaining.flatMap(row => [
                    ...row.videos.map(v => <tr key={`${row.subjectId}-v-${v.name}`}>
                      <td>{row.subject}{row.exam && <small>{row.exam}</small>}</td>
                      <td><Video size={13} aria-label="Video" /> {v.name}{v.scheduled ? <small>{v.scheduled} video zaten planlı</small> : null}</td>
                      <td>{v.remaining} / {v.total} video</td>
                      <td>{v.planned ? `+${v.planned}` : '—'}</td>
                      <td className={v.after === 0 ? 'is-done' : ''}>{v.after === 0 ? 'bitti' : `${v.after} video · ${minutesLabel(v.minutesAfter)}`}</td>
                    </tr>),
                    ...row.sources.map(s => <tr key={`${row.subjectId}-q-${s.name}`} className={s.status === 'finished' ? 'is-muted' : ''}>
                      <td>{row.subject}{row.exam && <small>{row.exam}</small>}</td>
                      <td><BookOpen size={13} aria-label="Soru kaynağı" /> {s.name}{s.isNew && <small className="wpi-new">yeni</small>}{s.status === 'finished' && <small>bitti</small>}</td>
                      <td>{s.remaining === null ? `${s.solved} çözüldü · toplam ?` : `${s.remaining} / ${s.total} soru`}</td>
                      <td>{s.planned ? `+${s.planned}` : '—'}</td>
                      <td className={s.after === 0 ? 'is-done' : ''}>{s.after === null ? '—' : s.after === 0 ? 'biter → sıradaki' : `${s.after} soru`}</td>
                    </tr>),
                    ...(row.unsourcedQuestions ? [<tr key={`${row.subjectId}-u`}><td>{row.subject}</td><td><em>Kaynaksız soru hedefi</em></td><td>—</td><td>+{row.unsourcedQuestions}</td><td>—</td></tr>] : []),
                  ])}
                  {!remaining.length && <tr><td colSpan={5} className="wpi-empty">Video kaynağı veya soru kaynağı yok. Video Planı’ndan kaynak ekleyin ya da JSON’daki “resources” ile tanımlayın.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <section className="plan-card" aria-labelledby="wpi-plan">
          <div className="plan-card-head"><h2 id="wpi-plan">Plan</h2><FileJson size={18} /></div>
          <div className="wpi-tabs" role="tablist">
            {([['auto', 'Otomatik öner', Wand2], ['json', 'JSON yapıştır', FileJson], ['prompt', 'Prompt', ClipboardCopy]] as const).map(([key, label, Icon]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'is-active' : ''} onClick={() => setTab(key)}><Icon size={15} />{label}</button>
            ))}
          </div>

          <div className="wpi-body">
            {tab === 'auto' && <div className="wpi-auto">
              <p className="admin-tool-hint">Seçili seviye ({level}, günde {minutesLabel(selectedOption?.minutes || 0)}) ile her gün aynı süreli bir hafta kurulur. Video izlenen dersten ertesi gün soru gelir; test kitabı biterse sıradaki aktif kaynağa geçilir.</p>
              <div className="wpi-controls">
                <label>Çalışma günü
                  <select value={studyDays} onChange={event => setStudyDays(Number(event.target.value))}>
                    {[5, 6, 7].map(n => <option key={n} value={n}>{n} gün{n === 6 ? ' (Pazar boş)' : n === 5 ? ' (hafta sonu boş)' : ''}</option>)}
                  </select>
                </label>
                <label>Video / soru dengesi: %{videoShare} video
                  <input type="range" min={0} max={100} step={10} value={videoShare} onChange={event => setVideoShare(Number(event.target.value))} />
                </label>
              </div>
              <button type="button" className="plan-submit" onClick={suggest}><Wand2 size={16} />Öneriyi oluştur</button>
              {autoNotes.length > 0 && <ul className="wpi-insights is-compact">{autoNotes.map((n, i) => <li key={i} className={`is-${n.tone}`}>{toneIcon(n.tone)}<span>{n.text}</span></li>)}</ul>}
              {draft && origin === 'suggested' && <p className="admin-tool-hint">Öneri aşağıdaki JSON alanına yazıldı; istersen düzenle, sonra “Kontrol et”.</p>}
            </div>}

            {tab === 'prompt' && <div className="wpi-prompt">
              <p className="admin-tool-hint">Bu prompt sitede saklanır. “Bağlamla kopyala”, kişinin kalan videolarını, soru kaynaklarını, çalışma ortalamasını ve geçen haftasını prompta ekler. Değişkenler: {'{{WEEK_START}} {{LEVEL}} {{DAILY_MINUTES}} {{STUDY_DAYS}} {{SUGGESTIONS}} {{CONTEXT_JSON}} {{SCHEMA_EXAMPLE}}'}</p>
              <textarea aria-label="Prompt şablonu" value={prompt} onChange={event => setPrompt(event.target.value)} rows={14} spellCheck={false} />
              <div className="admin-tool-toolbar">
                <button type="button" className="is-primary" onClick={() => void copyPrompt()}><ClipboardCopy size={15} />Bağlamla kopyala</button>
                <button type="button" disabled={prompt === promptSaved} onClick={() => void storePrompt(prompt)}><Save size={15} />Kaydet</button>
                <button type="button" onClick={() => void storePrompt(null)}><RotateCcw size={15} />Varsayılana dön</button>
              </div>
              <details className="wpi-details"><summary>Doldurulmuş prompt ({filledPrompt.length.toLocaleString('tr-TR')} karakter)</summary><pre>{filledPrompt}</pre></details>
            </div>}

            {(tab === 'json' || draft) && <div className="wpi-json">
              <label htmlFor="wpi-json">Plan JSON’u {origin === 'suggested' && draft ? <small>otomatik öneri</small> : null}</label>
              <textarea id="wpi-json" value={draft} rows={14} spellCheck={false} placeholder='{ "format": "examtracker.weekly-plan", "week_start": "…", "videos": [ … ], "questions": [ … ] }'
                onChange={event => { setDraft(event.target.value); if (origin === 'suggested' && !event.target.value) setOrigin('json') }}
                onPaste={() => setOrigin('json')} />
              {parsed.error && <p className="admin-tool-message is-error">{parsed.error}</p>}
              {weekMismatch && <p className="admin-tool-message is-error">JSON {parsed.plan!.week_start} haftası için; seçili hafta {monday}. Plan JSON’daki haftaya yazılır.</p>}
              <div className="admin-tool-toolbar">
                <button type="button" className="is-primary" disabled={!parsed.plan || busy} onClick={() => void check()}><CheckCircle2 size={15} />Kontrol et</button>
                <button type="button" onClick={() => { setDraft(exampleJson); setOrigin('json') }}><FileJson size={15} />Örnek JSON</button>
                {draft && <button type="button" onClick={() => { setDraft(''); setAutoNotes([]) }}>Temizle</button>}
              </div>
            </div>}
          </div>
        </section>

        {preview && <section className="plan-card" aria-labelledby="wpi-preview">
          <div className="plan-card-head"><h2 id="wpi-preview">JSON’dan alınanlar</h2><span className="plan-total">{preview.totals.videos} video · {preview.totals.questions} soru</span></div>
          <div className="wpi-body">
            {preview.errors.length > 0 && <ul className="wpi-issues is-error">{preview.errors.map((e, i) => <li key={i}><AlertTriangle size={14} /><code>{e.path}</code> {e.message}</li>)}</ul>}
            {preview.warnings.length > 0 && <ul className="wpi-issues">{preview.warnings.map((e, i) => <li key={i}><Info size={14} /><code>{e.path}</code> {e.message}</li>)}</ul>}
            {preview.resources.length > 0 && <div className="wpi-resources">
              <h3>Kaynaklar</h3>
              <ul>{preview.resources.map((r, i) => <li key={i}><span className={`wpi-badge is-${r.action}`}>{r.action === 'create' ? 'yeni' : 'güncelle'}</span>{r.subject} · {r.name}{r.total_questions ? ` · ${r.total_questions} soru` : ''}{r.total_videos ? ` · ${r.total_videos} video` : ''}</li>)}</ul>
            </div>}
            <p className="admin-tool-hint wpi-adjust-hint">{adjusted ? 'Planı değiştirdin; kaydet bu hâliyle yapılır ve JSON da güncellendi.' : 'Kaydetmeden önce sayıları + / − ile değiştirebilir, çöp kutusuyla satır kaldırabilir, Ekle ile yeni satır ekleyebilirsin.'}</p>
            <div className="wpi-days">
              {planDays.map(day => <div key={day.date} className="wpi-day">
                <h3>{dayName(preview.week_start, day.date)} <small>{formatTR(day.date)}</small></h3>
                <ul>
                  {day.videos.map(v => <li key={`v${v.index}`}><Video size={14} /><span><strong>{v.subject}</strong>{v.resource}</span>
                    <AmountStepper value={v.count} unit="video" label={`${dayName(preview.week_start, day.date)} ${v.subject} video`} min={VIDEO_COUNT_RANGE.min} max={VIDEO_COUNT_RANGE.max} disabled={busy} onStep={direction => adjust('video', v.index, direction)} />
                    <button type="button" className="wpi-remove" disabled={busy} aria-label={`${dayName(preview.week_start, day.date)} ${v.subject} videosunu kaldır`} title="Kaldır" onClick={() => removeRow('video', v.index)}><Trash2 size={14} /></button></li>)}
                  {day.questions.map(q => <li key={`q${q.index}`}><BookOpen size={14} /><span><strong>{q.subject}</strong>{[q.source, q.topic].filter(Boolean).join(' · ') || 'Ders hedefi'}</span>
                    <AmountStepper value={q.target} unit="soru" label={`${dayName(preview.week_start, day.date)} ${q.subject} soru`} min={QUESTION_TARGET_RANGE.min} max={QUESTION_TARGET_RANGE.max} disabled={busy} onStep={direction => adjust('question', q.index, direction)} />
                    <button type="button" className="wpi-remove" disabled={busy} aria-label={`${dayName(preview.week_start, day.date)} ${q.subject} soru hedefini kaldır`} title="Kaldır" onClick={() => removeRow('question', q.index)}><Trash2 size={14} /></button></li>)}
                  {!day.videos.length && !day.questions.length && <li className="wpi-day-empty">Bu gün boş</li>}
                </ul>
                <button type="button" className="wpi-add" disabled={busy} onClick={() => void addRow(day.date, 'day', `${dayName(preview.week_start, day.date)} için ekle`)}><Plus size={14} /> Ekle</button>
              </div>)}
              <div className="wpi-day is-week">
                <h3>Haftalık soru hedefleri <small>tüm hafta</small></h3>
                <ul>{weekQuestions.map(q => <li key={`w${q.index}`}><BookOpen size={14} /><span><strong>{q.subject}</strong>{[q.source, q.topic].filter(Boolean).join(' · ') || 'Haftalık hedef'}</span>
                  <AmountStepper value={q.target} unit="soru" label={`Haftalık ${q.subject} soru`} min={QUESTION_TARGET_RANGE.min} max={QUESTION_TARGET_RANGE.max} disabled={busy} onStep={direction => adjust('question', q.index, direction)} />
                  <button type="button" className="wpi-remove" disabled={busy} aria-label={`Haftalık ${q.subject} soru hedefini kaldır`} title="Kaldır" onClick={() => removeRow('question', q.index)}><Trash2 size={14} /></button></li>)}
                  {!weekQuestions.length && <li className="wpi-day-empty">Haftalık hedef yok</li>}</ul>
                <button type="button" className="wpi-add" disabled={busy} onClick={() => void addRow(preview.week_start, 'week', 'Haftalık soru hedefi ekle')}><Plus size={14} /> Haftalık hedef ekle</button>
              </div>
            </div>
            {preview.ok
              ? <div className="admin-tool-toolbar">
                  <button type="button" className="is-primary" disabled={busy} onClick={() => void apply('add')}><UploadCloud size={15} />Mevcut planın yanına ekle</button>
                  <button type="button" className="is-danger" disabled={busy} onClick={() => void apply('replace')}><RotateCcw size={15} />Haftayı bu planla değiştir</button>
                </div>
              : <p className="admin-tool-message is-error">Hataları düzeltin; hata varken hiçbir şey kaydedilmez.</p>}
          </div>
        </section>}

        <section className="plan-card" aria-labelledby="wpi-sources">
          <div className="plan-card-head"><h2 id="wpi-sources">Soru kaynakları</h2><BookOpen size={18} /></div>
          <div className="wpi-body">
            <p className="admin-tool-hint">Her derste kaynaklar sırayla kullanılır. Biten test kitabını “bitti” yapın; öneri ve prompt sıradaki aktif kaynağa geçer. Yeni kaynak JSON’daki “resources” ile eklenir.</p>
            <ul className="wpi-sources">
              {ctx.question_sources.map(s => {
                const subject = ctx.subjects.find(x => x.id === s.subject_id)
                const pct = s.total_questions ? Math.min(100, Math.round(Number(s.solved) / s.total_questions * 100)) : null
                return <li key={s.id} className={s.status === 'finished' ? 'is-muted' : ''}>
                  <span><strong>{s.name}</strong><small>{subject?.name}{subject?.exam ? ` · ${subject.exam}` : ''} · {s.status === 'finished' ? 'bitti' : 'aktif'}</small></span>
                  <span className="wpi-source-count">{s.solved}{s.total_questions ? ` / ${s.total_questions}` : ''} soru{pct !== null && <span className="wpi-bar"><span style={{ width: `${pct}%` }} /></span>}</span>
                  <button type="button" onClick={() => void editSource(s.id, s.name, s.status, s.total_questions)}>Düzenle</button>
                </li>
              })}
              {!ctx.question_sources.length && <li className="wpi-empty">Henüz soru kaynağı yok.</li>}
            </ul>
          </div>
        </section>

        <section className="plan-card" aria-labelledby="wpi-history">
          <div className="plan-card-head"><h2 id="wpi-history">Yüklenen planlar</h2><History size={18} /></div>
          <div className="wpi-body">
            <ul className="wpi-history">
              {history.map(row => <li key={row.id}>
                <details>
                  <summary>
                    <strong>{formatTR(row.week_start)} haftası</strong>
                    <span>{new Date(row.created_at).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })} · {row.origin === 'suggested' ? 'otomatik öneri' : 'JSON'} · {row.mode === 'replace' ? 'değiştirildi' : 'eklendi'} · {row.summary.totals?.videos ?? 0} video, {row.summary.totals?.questions ?? 0} soru</span>
                  </summary>
                  <div className="admin-tool-toolbar"><button type="button" onClick={() => { setDraft(JSON.stringify(row.payload, null, 2)); setOrigin('json'); setTab('json') }}>Düzenlemek için aç</button></div>
                  <pre>{JSON.stringify(row.payload, null, 2)}</pre>
                </details>
              </li>)}
              {!history.length && <li className="wpi-empty">Bu kişi için henüz plan yüklenmedi.</li>}
            </ul>
          </div>
        </section>
      </>}
    </div>
  )
}

