// Haftalık plan JSON'u, planlayıcı bağlamı ve otomatik plan önerisi.
// Saf fonksiyonlardır: Supabase'e erişmez, testlerde doğrudan çalışır.

export type PlanLevel = 'i+1' | 'i+2' | 'i+3'
export const PLAN_LEVELS: PlanLevel[] = ['i+1', 'i+2', 'i+3']
export const PLAN_FORMAT = 'examtracker.weekly-plan'

export interface PlanResource {
  subject: string; exam?: string; name: string; type?: 'video_ders' | 'soru_bankasi' | 'deneme' | 'kitap' | 'diger'
  total_questions?: number | null; already_solved?: number | null; total_videos?: number | null; avg_video_minutes?: number | null
  order?: number | null; status?: 'active' | 'finished'
}
export interface PlanVideo { date: string; subject: string; exam?: string; resource?: string; count: number }
export interface PlanQuestion { date?: string; period?: 'day' | 'week'; subject: string; exam?: string; target: number; source?: string; topic?: string }
export interface WeeklyPlanJson {
  format: typeof PLAN_FORMAT; version: 1; week_start: string
  level?: PlanLevel; daily_minutes?: number; study_days?: number; notes?: string
  resources?: PlanResource[]; videos?: PlanVideo[]; questions?: PlanQuestion[]
}

export interface ContextSubject { id: string; name: string; exam: string | null; exam_date: string | null; minutes_28d: number; last_studied: string | null }
export interface ContextVideoResource {
  id: string; subject_id: string; name: string; total_videos: number; watched: number; remaining: number
  scheduled_ahead: number; backlog: number; avg_minutes: number | null
}
export interface ContextQuestionSource {
  id: string; subject_id: string; name: string; type: string; total_questions: number | null; already_solved: number
  solved: number; remaining: number | null; status: 'active' | 'finished'; order: number
}
export interface PlannerContext {
  user_id: string; week_start: string
  study: { window_days: number; days_studied: number; total_minutes: number; avg_minutes_per_studied_day: number; per_day: { date: string; minutes: number }[] }
  subjects: ContextSubject[]
  video_resources: ContextVideoResource[]
  question_sources: ContextQuestionSource[]
  last_week: { videos: { subject_id: string; planned: number; watched: number }[]; questions: { subject_id: string | null; target: number; solved: number }[] }
  this_week: { videos: { date: string; subject_id: string; resource: string; count: number }[]; questions: { date: string; period: string; subject_id: string; topic: string | null; source: string | null; target: number }[] }
  question_pace: { minutes: number; questions: number } | null
  last_import: { id: string; created_at: string; origin: string; mode: string; week_start: string; summary: unknown } | null
}

export interface Insight { tone: 'info' | 'warn' | 'good'; text: string }

const DEFAULT_DAILY_MINUTES = 120
const DEFAULT_VIDEO_MINUTES = 30
const DEFAULT_MINUTES_PER_QUESTION = 1.5
const LEVEL_STEP: Record<PlanLevel, number> = { 'i+1': 0.1, 'i+2': 0.2, 'i+3': 0.3 }
const DAY_NAMES = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']

/* ─────────────── küçük yardımcılar ─────────────── */
export function normName(value: string | null | undefined) {
  return (value || '').trim().replace(/\s+/g, ' ').replace(/[İI]/g, 'i').replace(/ı/g, 'i').toLocaleLowerCase('tr-TR')
}
const examNorm = (value: string | null | undefined) => (value || '').trim().replace(/^(MEB[- ]|E-)/i, '').toUpperCase()
const num = (value: unknown) => Number(value) || 0
const round = (value: number, step: number) => Math.round(value / step) * step
export function addDays(key: string, days: number) {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().slice(0, 10)
}
export function mondayKey(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return addDays(key, day === 0 ? -6 : 1 - day)
}
export const dayName = (weekStart: string, date: string) => DAY_NAMES[Math.round((Date.parse(date) - Date.parse(weekStart)) / 86_400_000)] || date
export function minutesLabel(minutes: number) {
  const m = Math.round(minutes)
  const h = Math.floor(m / 60), r = m % 60
  return h && r ? `${h} sa ${r} dk` : h ? `${h} sa` : `${r} dk`
}

/** Planı ders adına (ve varsa sınavına) göre bağlamdaki derse eşler. */
export function findSubject(ctx: Pick<PlannerContext, 'subjects'>, name: string, exam?: string | null) {
  const matches = ctx.subjects.filter(s => normName(s.name) === normName(name) && (!exam || examNorm(s.exam) === examNorm(exam)))
  return matches.length === 1 ? matches[0] : null
}

/* ─────────────── JSON okuma ─────────────── */
export function parseWeeklyPlan(text: string): { plan: WeeklyPlanJson | null; error: string | null } {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')
  if (!trimmed) return { plan: null, error: 'JSON boş.' }
  let value: unknown
  try { value = JSON.parse(trimmed) }
  catch (error) { return { plan: null, error: `JSON okunamadı: ${(error as Error).message}` } }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { plan: null, error: 'JSON bir nesne olmalı ({ ... }).' }
  const plan = value as Partial<WeeklyPlanJson>
  if (plan.format && plan.format !== PLAN_FORMAT) return { plan: null, error: `"format" alanı "${PLAN_FORMAT}" olmalı.` }
  if (typeof plan.week_start !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(plan.week_start)) return { plan: null, error: '"week_start" YYYY-AA-GG biçiminde olmalı.' }
  for (const key of ['resources', 'videos', 'questions'] as const) {
    if (plan[key] !== undefined && !Array.isArray(plan[key])) return { plan: null, error: `"${key}" bir dizi olmalı.` }
  }
  if (!plan.videos?.length && !plan.questions?.length && !plan.resources?.length) return { plan: null, error: 'Planda video, soru veya kaynak yok.' }
  return { plan: { format: PLAN_FORMAT, version: 1, ...plan } as WeeklyPlanJson, error: null }
}

/* ─────────────── tempo ve seviye ─────────────── */
/** Çalışılan günlerin ortalaması; veri azsa varsayılan. */
export function baseDailyMinutes(ctx: Pick<PlannerContext, 'study'>) {
  const avg = num(ctx.study.avg_minutes_per_studied_day)
  return ctx.study.days_studied >= 3 && avg > 0 ? avg : DEFAULT_DAILY_MINUTES
}

/** Geçen haftanın planlanan / yapılan oranı (video + soru). Plan yoksa null. */
export function lastWeekCompletion(ctx: Pick<PlannerContext, 'last_week'>) {
  const planned = ctx.last_week.videos.reduce((s, v) => s + num(v.planned), 0)
  const watched = ctx.last_week.videos.reduce((s, v) => s + Math.min(num(v.watched), num(v.planned)), 0)
  const target = ctx.last_week.questions.reduce((s, q) => s + num(q.target), 0)
  const solved = ctx.last_week.questions.reduce((s, q) => s + Math.min(num(q.solved), num(q.target)), 0)
  const parts = [planned ? watched / planned : null, target ? solved / target : null].filter((x): x is number => x !== null)
  return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null
}

export interface LevelOption { level: PlanLevel; minutes: number; increase: number; note: string }
/** i+1 / i+2 / i+3: mevcut ortalamanın biraz üstü. Geçen hafta yetişilemediyse artış yarıya iner. */
export function levelOptions(ctx: Pick<PlannerContext, 'study' | 'last_week'>): LevelOption[] {
  const base = baseDailyMinutes(ctx)
  const completion = lastWeekCompletion(ctx)
  const damp = completion !== null && completion < 0.6 ? 0.5 : 1
  return PLAN_LEVELS.map(level => {
    const increase = LEVEL_STEP[level] * damp
    const minutes = Math.min(600, Math.max(30, round(base * (1 + increase), 15)))
    const note = level === 'i+1' ? 'Rahat: alışkanlığı korur' : level === 'i+2' ? 'Dengeli: hissedilir ilerleme' : 'Zorlayıcı: sınav temposu'
    return { level, minutes, increase, note }
  })
}

export function minutesPerQuestion(ctx: Pick<PlannerContext, 'question_pace'>) {
  const pace = ctx.question_pace
  if (!pace || num(pace.questions) < 50 || num(pace.minutes) <= 0) return DEFAULT_MINUTES_PER_QUESTION
  return Math.min(4, Math.max(0.75, num(pace.minutes) / num(pace.questions)))
}

/* ─────────────── otomatik plan ─────────────── */
export interface SuggestOptions { level: PlanLevel; studyDays?: number; videoShare?: number; maxSubjectsPerDay?: number }

interface SourceCursor { name: string; left: number }

/** Önceki çalışmalara göre sabit günlük süreli bir hafta kurar; soru kaynakları biterse sıradakine geçer. */
export function buildSuggestedPlan(ctx: PlannerContext, options: SuggestOptions): { plan: WeeklyPlanJson; notes: Insight[] } {
  const notes: Insight[] = []
  const weekStart = mondayKey(ctx.week_start)
  const studyDays = Math.min(7, Math.max(1, options.studyDays ?? 6))
  const perDaySubjects = Math.max(1, options.maxSubjectsPerDay ?? 2)
  const level = levelOptions(ctx).find(o => o.level === options.level) || levelOptions(ctx)[0]
  const daily = level.minutes
  const subjectById = new Map(ctx.subjects.map(s => [s.id, s]))
  const label = (subjectId: string) => subjectById.get(subjectId)?.name || 'Ders'
  const exam = (subjectId: string) => subjectById.get(subjectId)?.exam || undefined
  const ambiguous = (subjectId: string) => ctx.subjects.filter(s => normName(s.name) === normName(label(subjectId))).length > 1
  const subjectFields = (subjectId: string) => ({ subject: label(subjectId), ...(ambiguous(subjectId) && exam(subjectId) ? { exam: exam(subjectId) } : {}) })

  // Planlanmamış kalan videolar (geçmişte izlenmeyenler de dahil).
  const videoPool = ctx.video_resources
    .map(r => ({ ...r, avg: num(r.avg_minutes) || DEFAULT_VIDEO_MINUTES, available: Math.max(0, num(r.remaining) - num(r.scheduled_ahead)) }))
    .filter(r => r.available > 0 && subjectById.has(r.subject_id))
  const share = videoPool.length ? Math.min(1, Math.max(0, options.videoShare ?? 0.5)) : 0
  const videoPerDay = daily * share
  const questionPerDay = daily - videoPerDay

  // Haftalık video kotası, kalan dakika oranında.
  const totalLeft = videoPool.reduce((s, r) => s + r.available * r.avg, 0)
  const weekVideoMinutes = videoPerDay * studyDays
  const quota = new Map(videoPool.map(r => [r.id, Math.min(r.available, Math.max(1, Math.round((weekVideoMinutes * (r.available * r.avg) / (totalLeft || 1)) / r.avg)))]))

  const days = Array.from({ length: studyDays }, (_, i) => addDays(weekStart, i))
  const videos: PlanVideo[] = []
  const videoSubjectsByDay = new Map<string, Set<string>>()
  days.forEach((date, dayIndex) => {
    if (videoPerDay <= 0) return
    const candidates = videoPool.filter(r => (quota.get(r.id) || 0) > 0)
      .sort((a, b) => (quota.get(b.id)! * b.avg) - (quota.get(a.id)! * a.avg) || ((a.name < b.name) ? -1 : 1))
    const chosen: typeof videoPool = []
    // Günü dönüşümlü başlat ki aynı ders her gün ilk sırada olmasın.
    const rotated = candidates.length ? [...candidates.slice(dayIndex % candidates.length), ...candidates.slice(0, dayIndex % candidates.length)] : []
    for (const r of rotated) {
      if (chosen.length >= perDaySubjects) break
      if (!chosen.some(c => c.subject_id === r.subject_id)) chosen.push(r)
    }
    let budget = videoPerDay
    const counts = new Map<string, number>()
    let progressed = true
    while (progressed) {
      progressed = false
      for (const r of chosen) {
        const left = quota.get(r.id) || 0
        if (left <= 0 || budget < r.avg * 0.5) continue
        counts.set(r.id, (counts.get(r.id) || 0) + 1)
        quota.set(r.id, left - 1)
        budget -= r.avg
        progressed = true
      }
    }
    if (!counts.size && chosen[0]) { counts.set(chosen[0].id, 1); quota.set(chosen[0].id, (quota.get(chosen[0].id) || 1) - 1) }
    for (const r of chosen) {
      const count = counts.get(r.id)
      if (!count) continue
      videos.push({ date, ...subjectFields(r.subject_id), resource: r.name, count })
      if (!videoSubjectsByDay.has(date)) videoSubjectsByDay.set(date, new Set())
      videoSubjectsByDay.get(date)!.add(r.subject_id)
    }
  })

  // Soru kaynakları: ders başına sıraya göre aktif kaynaklar; biten sıradakine devreder.
  const cursors = new Map<string, SourceCursor[]>()
  for (const s of [...ctx.question_sources].sort((a, b) => num(a.order) - num(b.order) || (a.name < b.name ? -1 : 1))) {
    if (s.status !== 'active' || !subjectById.has(s.subject_id)) continue
    const left = s.remaining === null ? Number.POSITIVE_INFINITY : num(s.remaining)
    if (left <= 0) continue
    cursors.set(s.subject_id, [...(cursors.get(s.subject_id) || []), { name: s.name, left }])
  }
  const lastWeekVideoSubjects = new Set(ctx.last_week.videos.filter(v => num(v.watched) > 0).map(v => v.subject_id))
  const questionSubjects = new Set<string>([...cursors.keys(), ...videos.map(v => findSubject(ctx, v.subject, v.exam)?.id).filter((x): x is string => !!x), ...lastWeekVideoSubjects])
  const pace = minutesPerQuestion(ctx)
  const perDayQuestions = Math.max(0, round(questionPerDay / pace, 5))
  const lastQuestionDay = new Map<string, number>()
  const missingSourceWarned = new Set<string>()
  const questions: PlanQuestion[] = []

  days.forEach((date, dayIndex) => {
    if (perDayQuestions <= 0 || !questionSubjects.size) return
    const yesterday = dayIndex > 0 ? videoSubjectsByDay.get(days[dayIndex - 1]) : undefined
    const watchedEarlier = new Set(days.slice(0, dayIndex).flatMap(d => [...(videoSubjectsByDay.get(d) || [])]))
    const ranked = [...questionSubjects].map(id => ({
      id,
      score: (yesterday?.has(id) ? 100 : 0) + (watchedEarlier.has(id) ? 10 : 0) + (cursors.has(id) ? 5 : 0)
        + (dayIndex - (lastQuestionDay.get(id) ?? -7)) * 3,
    })).sort((a, b) => b.score - a.score || (label(a.id) < label(b.id) ? -1 : 1))
    const chosen = ranked.slice(0, perDaySubjects).map(r => r.id)
    const each = Math.max(5, Math.floor(perDayQuestions / chosen.length / 5) * 5)
    const split = chosen.map((_, i) => i === 0 ? Math.max(5, perDayQuestions - each * (chosen.length - 1)) : each)
    chosen.forEach((subjectId, i) => {
      lastQuestionDay.set(subjectId, dayIndex)
      const baseTopic = yesterday?.has(subjectId) ? `${DAY_NAMES[dayIndex - 1]} izlenen videolar` : watchedEarlier.has(subjectId) ? 'Haftanın konuları tekrar' : 'Karışık tekrar'
      let need = split[i]
      const list = cursors.get(subjectId) || []
      let part = 0
      while (need > 0 && list.length) {
        const source = list[0]
        const amount = Math.min(need, source.left)
        questions.push({ date, ...subjectFields(subjectId), target: amount, source: source.name, topic: part === 0 ? baseTopic : `${baseTopic} – ${source.name}` })
        part += 1
        source.left -= amount
        need -= amount
        if (source.left <= 0) {
          list.shift()
          notes.push({ tone: 'info', text: `${label(subjectId)}: "${source.name}" ${DAY_NAMES[dayIndex]} bitiyor${list[0] ? `, sonra "${list[0].name}" kaynağına geçiliyor` : '; sıradaki kaynak tanımlı değil'}.` })
        }
      }
      if (!list.length) cursors.delete(subjectId)
      if (need > 0) {
        questions.push({ date, ...subjectFields(subjectId), target: need, topic: part === 0 ? baseTopic : `${baseTopic} – ek kaynak` })
        if (!missingSourceWarned.has(subjectId)) {
          missingSourceWarned.add(subjectId)
          notes.push({ tone: 'warn', text: `${label(subjectId)} için aktif soru kaynağı yok; hedef kaynaksız yazıldı. Yeni test kitabı ekleyin.` })
        }
      }
    })
  })

  const videoMinutes = videos.reduce((s, v) => s + v.count * (videoPool.find(r => r.name === v.resource)?.avg || DEFAULT_VIDEO_MINUTES), 0)
  notes.unshift({ tone: 'info', text: `${level.level}: günde ${minutesLabel(daily)} (≈${minutesLabel(videoMinutes / studyDays)} video + ${perDayQuestions} soru, soru başı ${pace.toFixed(1)} dk), ${studyDays} gün.` })
  if (studyDays < 7) notes.push({ tone: 'info', text: `${DAY_NAMES.slice(studyDays).join(', ')}: plan boş; haftalık tekrar veya deneme günü.` })

  return {
    plan: {
      format: PLAN_FORMAT, version: 1, week_start: weekStart, level: level.level, daily_minutes: daily, study_days: studyDays,
      notes: `Otomatik öneri (${level.level}). Son ${ctx.study.window_days} günde ${ctx.study.days_studied} gün çalışıldı, ortalama ${minutesLabel(baseDailyMinutes(ctx))}.`,
      videos, questions,
    },
    notes,
  }
}

/* ─────────────── kalanlar ─────────────── */
export interface RemainingRow {
  subjectId: string; subject: string; exam: string | null
  videos: { name: string; total: number; watched: number; remaining: number; scheduled: number; planned: number; after: number; minutesAfter: number }[]
  sources: { name: string; status: string; total: number | null; solved: number; remaining: number | null; planned: number; after: number | null; isNew: boolean }[]
  plannedQuestions: number; unsourcedQuestions: number
}

/** Hangi dersten ne kaldığını ve bu plan uygulanınca ne kalacağını gösterir. */
export function remainingBySubject(ctx: PlannerContext, plan?: WeeklyPlanJson | null): RemainingRow[] {
  const rows = new Map<string, RemainingRow>()
  const row = (subjectId: string) => {
    if (!rows.has(subjectId)) {
      const s = ctx.subjects.find(x => x.id === subjectId)
      rows.set(subjectId, { subjectId, subject: s?.name || 'Ders', exam: s?.exam || null, videos: [], sources: [], plannedQuestions: 0, unsourcedQuestions: 0 })
    }
    return rows.get(subjectId)!
  }
  for (const r of ctx.video_resources) {
    const remaining = num(r.remaining)
    row(r.subject_id).videos.push({ name: r.name, total: num(r.total_videos), watched: num(r.watched), remaining, scheduled: num(r.scheduled_ahead), planned: 0, after: remaining, minutesAfter: 0 })
  }
  for (const s of ctx.question_sources) {
    row(s.subject_id).sources.push({ name: s.name, status: s.status, total: s.total_questions, solved: num(s.solved), remaining: s.remaining, planned: 0, after: s.remaining, isNew: false })
  }
  for (const r of plan?.resources || []) {
    const subject = findSubject(ctx, r.subject, r.exam)
    if (!subject || r.type === 'video_ders') continue
    const target = row(subject.id)
    const existing = target.sources.find(s => normName(s.name) === normName(r.name))
    if (existing) {
      if (typeof r.total_questions === 'number') { existing.total = r.total_questions; existing.remaining = Math.max(0, r.total_questions - existing.solved); existing.after = existing.remaining }
    } else {
      const total = typeof r.total_questions === 'number' ? r.total_questions : null
      const solved = num(r.already_solved)
      target.sources.push({ name: r.name, status: r.status || 'active', total, solved, remaining: total === null ? null : Math.max(0, total - solved), planned: 0, after: total === null ? null : Math.max(0, total - solved), isNew: true })
    }
  }
  for (const v of plan?.videos || []) {
    const subject = findSubject(ctx, v.subject, v.exam)
    if (!subject) continue
    const list = row(subject.id).videos
    const target = (v.resource ? list.find(x => normName(x.name) === normName(v.resource)) : list.length === 1 ? list[0] : undefined)
    if (target) target.planned += num(v.count)
  }
  for (const q of plan?.questions || []) {
    const subject = findSubject(ctx, q.subject, q.exam)
    if (!subject) continue
    const target = row(subject.id)
    target.plannedQuestions += num(q.target)
    const source = q.source ? target.sources.find(s => normName(s.name) === normName(q.source)) : undefined
    if (source) source.planned += num(q.target)
    else if (q.source) target.sources.push({ name: q.source, status: 'active', total: null, solved: 0, remaining: null, planned: num(q.target), after: null, isNew: true })
    else target.unsourcedQuestions += num(q.target)
  }
  for (const r of rows.values()) {
    for (const v of r.videos) {
      v.after = Math.max(0, v.remaining - v.scheduled - v.planned)
      const avg = num(ctx.video_resources.find(x => x.subject_id === r.subjectId && x.name === v.name)?.avg_minutes) || DEFAULT_VIDEO_MINUTES
      v.minutesAfter = v.after * avg
    }
    for (const s of r.sources) s.after = s.remaining === null ? null : Math.max(0, s.remaining - s.planned)
  }
  return [...rows.values()]
    .filter(r => r.videos.length || r.sources.length || r.plannedQuestions)
    .sort((a, b) => (a.exam || '~').localeCompare(b.exam || '~', 'tr') || a.subject.localeCompare(b.subject, 'tr'))
}

/* ─────────────── önceki haftadan öneriler ─────────────── */
export function weeklyInsights(ctx: PlannerContext, today = new Date().toISOString().slice(0, 10)): Insight[] {
  const out: Insight[] = []
  const name = (id: string | null) => ctx.subjects.find(s => s.id === id)?.name || 'Ders'
  const { days_studied, window_days } = ctx.study
  if (days_studied < 3) out.push({ tone: 'warn', text: `Son ${window_days} günde yalnızca ${days_studied} gün kayıt var; günlük süre için ${minutesLabel(DEFAULT_DAILY_MINUTES)} varsayıldı.` })
  else out.push({ tone: 'info', text: `Son ${window_days} günde ${days_studied} gün çalışıldı; çalışılan gün ortalaması ${minutesLabel(baseDailyMinutes(ctx))}.` })

  const completion = lastWeekCompletion(ctx)
  if (completion !== null) {
    const pct = Math.round(completion * 100)
    out.push(completion >= 0.9
      ? { tone: 'good', text: `Geçen hafta planın %${pct}'i yapıldı; i+2 veya i+3 güvenle denenebilir.` }
      : completion < 0.6
        ? { tone: 'warn', text: `Geçen hafta planın yalnızca %${pct}'i yapıldı; artışlar yarıya indirildi, i+1 önerilir.` }
        : { tone: 'info', text: `Geçen hafta planın %${pct}'i yapıldı; i+1 veya i+2 uygun.` })
  }
  for (const v of ctx.last_week.videos) {
    const planned = num(v.planned), watched = num(v.watched)
    if (planned && watched / planned < 0.7) out.push({ tone: 'warn', text: `${name(v.subject_id)}: geçen hafta ${watched}/${planned} video izlendi; ${planned - watched} video bu haftaya taşınmalı.` })
  }
  for (const q of ctx.last_week.questions) {
    const target = num(q.target), solved = num(q.solved)
    if (target && solved / target < 0.7) out.push({ tone: 'warn', text: `${name(q.subject_id)}: geçen hafta ${solved}/${target} soru çözüldü.` })
  }
  for (const s of ctx.question_sources) {
    if (s.status !== 'active' || s.remaining === null) continue
    if (s.remaining === 0) out.push({ tone: 'warn', text: `${name(s.subject_id)}: "${s.name}" bitti; "bitti" olarak işaretleyip yeni kaynak ekleyin.` })
    else if (s.remaining < 150) out.push({ tone: 'info', text: `${name(s.subject_id)}: "${s.name}" kaynağında ${s.remaining} soru kaldı; bu hafta bitebilir.` })
  }
  const withVideos = new Set(ctx.video_resources.filter(r => num(r.remaining) > 0).map(r => r.subject_id))
  const withSources = new Set(ctx.question_sources.filter(s => s.status === 'active' && (s.remaining === null || s.remaining > 0)).map(s => s.subject_id))
  for (const id of withVideos) if (!withSources.has(id)) out.push({ tone: 'info', text: `${name(id)}: aktif soru kaynağı yok; video sonrası sorular kaynaksız planlanır.` })
  const backlog = ctx.video_resources.reduce((s, r) => s + num(r.backlog), 0)
  if (backlog) out.push({ tone: 'warn', text: `Önceki haftalardan izlenmemiş ${backlog} video var; öneri bunları kalanlara dahil eder.` })
  for (const s of ctx.subjects) {
    if (!withVideos.has(s.id) && !withSources.has(s.id)) continue
    const idle = s.last_studied ? Math.round((Date.parse(ctx.week_start) - Date.parse(s.last_studied)) / 86_400_000) : null
    if (idle === null || idle >= 14) out.push({ tone: 'warn', text: `${s.name}: ${idle === null ? 'hiç çalışma kaydı yok' : `${idle} gündür çalışılmadı`}.` })
  }
  // Sınav tarihine göre video temposu.
  const exams = new Map<string, { date: string; minutes: number }>()
  for (const s of ctx.subjects) {
    if (!s.exam || !s.exam_date || s.exam_date <= today) continue
    const minutes = ctx.video_resources.filter(r => r.subject_id === s.id).reduce((sum, r) => sum + num(r.remaining) * (num(r.avg_minutes) || DEFAULT_VIDEO_MINUTES), 0)
    const entry = exams.get(s.exam) || { date: s.exam_date, minutes: 0 }
    entry.minutes += minutes
    exams.set(s.exam, entry)
  }
  for (const [examName, { date, minutes }] of exams) {
    if (!minutes) continue
    const weeks = Math.max(1, Math.floor((Date.parse(date) - Date.parse(ctx.week_start)) / (7 * 86_400_000)) - 2)
    out.push({ tone: 'info', text: `${examName} (${date}): kalan ${minutesLabel(minutes)} video; son 2 hafta tekrara ayrılırsa haftada ≈${minutesLabel(minutes / weeks)} video gerekir.` })
  }
  return out
}

/* ─────────────── prompt ─────────────── */
/** Prompt'a konacak, kimlik içermeyen okunur bağlam. */
export function promptContext(ctx: PlannerContext) {
  const name = (id: string | null) => ctx.subjects.find(s => s.id === id)
  return {
    week_start: ctx.week_start,
    study_last_28_days: { days_studied: ctx.study.days_studied, avg_minutes_per_studied_day: num(ctx.study.avg_minutes_per_studied_day), per_day: ctx.study.per_day },
    minutes_per_question: Number(minutesPerQuestion(ctx).toFixed(2)),
    subjects: ctx.subjects.map(s => ({ subject: s.name, exam: s.exam, exam_date: s.exam_date, minutes_28d: num(s.minutes_28d), last_studied: s.last_studied })),
    video_resources: ctx.video_resources.map(r => ({ subject: name(r.subject_id)?.name, exam: name(r.subject_id)?.exam, resource: r.name, total: num(r.total_videos), watched: num(r.watched), remaining: num(r.remaining), already_scheduled: num(r.scheduled_ahead), avg_minutes: num(r.avg_minutes) || null })),
    question_sources: ctx.question_sources.map(s => ({ subject: name(s.subject_id)?.name, exam: name(s.subject_id)?.exam, source: s.name, type: s.type, total: s.total_questions, solved: num(s.solved), remaining: s.remaining, status: s.status, order: num(s.order) })),
    last_week: {
      videos: ctx.last_week.videos.map(v => ({ subject: name(v.subject_id)?.name, planned: num(v.planned), watched: num(v.watched) })),
      questions: ctx.last_week.questions.map(q => ({ subject: name(q.subject_id)?.name, target: num(q.target), solved: num(q.solved) })),
    },
    already_planned_this_week: {
      videos: ctx.this_week.videos.map(v => ({ date: v.date, subject: name(v.subject_id)?.name, resource: v.resource, count: num(v.count) })),
      questions: ctx.this_week.questions.map(q => ({ date: q.date, period: q.period, subject: name(q.subject_id)?.name, topic: q.topic, source: q.source, target: num(q.target) })),
    },
  }
}

export const PLAN_SCHEMA_EXAMPLE: WeeklyPlanJson = {
  format: PLAN_FORMAT, version: 1, week_start: '2026-12-07', level: 'i+1', daily_minutes: 270, study_days: 6,
  notes: 'Kısa gerekçe',
  resources: [{ subject: 'Tarih', exam: 'AGS', name: 'Yeni Tarih Test Kitabı', type: 'soru_bankasi', total_questions: 1200, already_solved: 0 }],
  videos: [{ date: '2026-12-07', subject: 'Tarih', exam: 'AGS', resource: 'MEB AGS Tarih Video Ders Notları', count: 3 }],
  questions: [
    { date: '2026-12-08', subject: 'Tarih', exam: 'AGS', target: 40, source: 'MEB AGS Tarih Soru Bankası Çözümlü', topic: 'Pazartesi izlenen konular' },
    { period: 'week', date: '2026-12-07', subject: 'Sözel Yetenek', target: 150, topic: 'Paragraf' },
  ],
}

export const DEFAULT_PLANNER_PROMPT = `Sen sınav koçusun. Amaç: sınavda en yüksek neti almak için sürdürülebilir, her gün sabit süreli bir HAFTALIK plan.

Hafta: {{WEEK_START}} (Pazartesi) · Seviye: {{LEVEL}} · Günlük hedef süre: {{DAILY_MINUTES}} dakika · Çalışma günü: {{STUDY_DAYS}}

Kurallar:
1. Seviye i+1 / i+2 / i+3, kişinin son 28 günde çalıştığı GÜNLERİN ortalama süresinin %10 / %20 / %30 üstüdür. Her gün aynı süreyi koru; bir güne yüklenme.
2. Video: yalnızca "video_resources" içindeki kaynakları kullan; "remaining - already_scheduled" sayısını aşma. Video süresi = count × avg_minutes (yoksa 30 dk). Günde en fazla 2 farklı dersin videosu.
3. Soru: bir dersin videosu izlendiyse ertesi gün o dersten soru koy (aralıklı tekrar). Soru sayısı = soru süresi / minutes_per_question.
4. Soru kaynakları dinamik: her derste "order" sırasıyla "active" kaynakları kullan. Bir kaynağın "remaining" değeri biterse kalan soruyu sıradaki kaynağa yaz. Kaynak yoksa "source" alanını boş bırak ve "notes" içinde yeni kaynak öner. Yeni bir test kitabı önereceksen "resources" dizisine ekle.
5. Geçen hafta ("last_week") yetişmeyen dersleri önceliklendir; tamamlanma oranı %60'ın altındaysa yükü artırma.
6. "already_planned_this_week" içindekileri tekrar yazma.
7. Ders ve kaynak adlarını bağlamdaki gibi AYNEN yaz. Aynı ders birden fazla sınavda varsa "exam" alanını ekle.
8. Aynı gün aynı ders için iki soru hedefi yazacaksan "topic" alanlarını farklı yaz.

Kişinin önceki haftaya göre durumu:
{{SUGGESTIONS}}

Bağlam (JSON):
{{CONTEXT_JSON}}

YALNIZCA aşağıdaki biçimde, açıklama veya kod bloğu olmadan geçerli bir JSON döndür:
{{SCHEMA_EXAMPLE}}`

export function fillPrompt(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (match, key: string) => key in vars ? String(vars[key]) : match)
}

/** Bounds enforced by import_weekly_plan (weekly_plan_import.sql). */
export const VIDEO_COUNT_RANGE = { min: 1, max: 50 } as const
export const QUESTION_TARGET_RANGE = { min: 1, max: 100_000 } as const
const QUESTION_STEP = 5

/** Next video count or question target for a +/− press; questions move to the next multiple of 5. */
export function stepPlanAmount(kind: 'video' | 'question', value: number, direction: 1 | -1) {
  if (kind === 'video') return Math.min(VIDEO_COUNT_RANGE.max, Math.max(VIDEO_COUNT_RANGE.min, Math.round(value) + direction))
  const next = direction > 0 ? Math.floor(value / QUESTION_STEP) * QUESTION_STEP + QUESTION_STEP : Math.ceil(value / QUESTION_STEP) * QUESTION_STEP - QUESTION_STEP
  return Math.min(QUESTION_TARGET_RANGE.max, Math.max(QUESTION_TARGET_RANGE.min, next))
}

/** Returns a copy of the plan with one row's amount changed, or null when the row is missing or already at its limit. */
export function adjustPlanAmount(plan: WeeklyPlanJson, kind: 'video' | 'question', index: number, direction: 1 | -1): WeeklyPlanJson | null {
  const rows = kind === 'video' ? plan.videos : plan.questions
  const row = rows?.[index]
  if (!row) return null
  const current = kind === 'video' ? (row as PlanVideo).count : (row as PlanQuestion).target
  if (typeof current !== 'number' || !Number.isFinite(current)) return null
  const next = stepPlanAmount(kind, current, direction)
  if (next === current) return null
  const copy = rows!.map((value, i) => i === index ? { ...value, [kind === 'video' ? 'count' : 'target']: next } : value)
  return kind === 'video' ? { ...plan, videos: copy as PlanVideo[] } : { ...plan, questions: copy as PlanQuestion[] }
}

/** Returns a copy of the plan without one video or question row, or null when the row is missing. */
export function removePlanRow(plan: WeeklyPlanJson, kind: 'video' | 'question', index: number): WeeklyPlanJson | null {
  const rows = kind === 'video' ? plan.videos : plan.questions
  if (!rows?.[index]) return null
  const copy = rows.filter((_, i) => i !== index)
  return kind === 'video' ? { ...plan, videos: copy as PlanVideo[] } : { ...plan, questions: copy as PlanQuestion[] }
}

/** Returns a copy of the plan with one more row; amounts are kept inside the limits the import accepts. */
export function addPlanRow(plan: WeeklyPlanJson, row: { kind: 'video'; value: PlanVideo } | { kind: 'question'; value: PlanQuestion }): WeeklyPlanJson {
  if (row.kind === 'video') {
    const count = Math.min(VIDEO_COUNT_RANGE.max, Math.max(VIDEO_COUNT_RANGE.min, Math.round(row.value.count)))
    return { ...plan, videos: [...(plan.videos || []), { ...row.value, count }] }
  }
  const target = Math.min(QUESTION_TARGET_RANGE.max, Math.max(QUESTION_TARGET_RANGE.min, Math.round(row.value.target)))
  return { ...plan, questions: [...(plan.questions || []), { ...row.value, target }] }
}
