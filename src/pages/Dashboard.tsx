import { examHasPoints } from '../lib/examTemplates'
import './Dashboard.css'
import { usePomodoroPreferences } from '../lib/usePomodoroPreferences'
import { selectedPomodoro, pomodoroChoices, pomodoroMode, pomodoroLabel } from '../lib/pomodoroPresets'
import { localDayKey, mondayOf } from '../lib/statsPeriod'
import { useEffect, useState, useMemo, useRef } from 'react'
import { supabase, getCurrentUser } from '../lib/supabase'
import { VIDEO_PLAN_COLUMNS } from '../lib/videoPlanData'
import { useNavigate } from 'react-router-dom'
import { useTimerStore } from '../lib/timerStore'
import { useAdminStore } from '../lib/adminStore'
import { fireSwal } from '../lib/lazySwal'
import { Shield, Globe, BookOpen, Calculator, Target } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { findWeeklyPlans } from '../lib/weeklyPlanDates'
import { actualProfileName, profileNameLabel } from '../lib/profileName'
import { communityBoard } from '../lib/communityVisibility'
import type { CommunityEntry } from '../lib/communityVisibility'
import { defaultVocabularyText } from '../lib/defaultVocabulary'
import { getAvailableDays, extractDayContent } from '../lib/vocabularyHelper'
import DashboardBento from '../components/dashboard/DashboardBento'
import { allocateStudied, PALETTE } from '../components/dashboard/model'
import type { DashboardModel, PlanTask } from '../components/dashboard/model'
import { useQuestionData } from '../lib/useQuestionData'
import { analyzeQuestions } from '../lib/questionAnalytics'

// ─── Exam meta ───────────────────────────────────────────────────────────────
const examMeta: Record<string, { icon: LucideIcon; gradient: string; accent: string }> = {
  AGS:   { icon: Shield,     gradient: 'from-[#1e3a5f] to-[#2563eb]', accent: '#2563eb' },
  YDS:   { icon: Globe,      gradient: 'from-[#1a365d] to-[#0891b2]', accent: '#0891b2' },
  IELTS: { icon: BookOpen,   gradient: 'from-[#1e293b] to-[#7c3aed]', accent: '#7c3aed' },
  ALES:  { icon: Calculator, gradient: 'from-[#1a2744] to-[#059669]', accent: '#059669' },
}

// ─── Tarih yardımcıları ───────────────────────────────────────────────────────
const DAY_LABELS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']

function getMonday(d: Date) {
  const date = new Date(d)
  const day = date.getDay()
  const diff = date.getDate() - day + (day === 0 ? -6 : 1)
  date.setDate(diff)
  date.setHours(0, 0, 0, 0)
  return date
}

function localDateStr(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function sessionLocalDate(isoStr: string) {
  const d = new Date(isoStr)
  return localDateStr(d)
}

function daysBetween(a: Date, b: Date) {
  const msPerDay = 86400000
  return Math.floor((b.getTime() - a.getTime()) / msPerDay)
}


export default function Dashboard() {
  const navigate = useNavigate()
  const pomodoro = usePomodoroPreferences()
  const setSelExam = useTimerStore(state => state.setSelExam)
  const setSelSubject = useTimerStore(state => state.setSelSubject)
  const setSelResource = useTimerStore(state => state.setSelResource)
  const setMode = useTimerStore(state => state.setMode)
  const resetTimer = useTimerStore(state => state.resetTimer)
  const { impersonatedUserId, isAdmin } = useAdminStore()
  
  const [questionWeek] = useState(() => localDayKey(mondayOf(new Date())))
  const questionSource = useQuestionData()
  const questionData = useMemo(() => analyzeQuestions(questionSource.plans, questionSource.logs, questionWeek), [questionSource.plans, questionSource.logs, questionWeek])
  const questions = { loading: questionSource.loading, error: questionSource.error, solved: questionData.solved, target: questionData.target, progress: questionData.progress, remaining: questionData.remaining, today: questionData.today, retry: questionSource.retry }
  const [displayName, setDisplayName] = useState<string>('Kullanıcı')
  const [showNameModal, setShowNameModal] = useState(false)
  const [tempName, setTempName] = useState('')

  const [exams, setExams]     = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])
  const [resources, setResources] = useState<any[]>([])
  const [weekSessions, setWeekSessions] = useState<any[]>([])
  const [weekPlanItems, setWeekPlanItems] = useState<any[]>([])
  const [pomSettings, setPomSettings] = useState({ long_focus_minutes: 50, long_break_minutes: 10, short_focus_minutes: 25, short_break_minutes: 5 })

  // Streak
  const [streak, setStreak] = useState(0)

  // Dün çalışılanlar (spaced repetition)
  const [yesterdaySessions, setYesterdaySessions] = useState<any[]>([])

  // Sınav geri sayım
  const [selectedCountdownExam, setSelectedCountdownExam] = useState('')

  // Haftalık rapor
  const [generating, setGenerating] = useState(false)

  // Hızlı başla
  const [quickExam, setQuickExam]     = useState('')
  const [quickSubject, setQuickSubject] = useState('')
  const [quickResource, setQuickResource] = useState('')
  
  // YKS/YDT Vocabulary State
  const [vocabText, setVocabText] = useState('')
  const [selectedVocabDay, setSelectedVocabDay] = useState<number | ''>('')

  // Leaderboard & Günlük Mesaj
  const [leaderboard, setLeaderboard] = useState<CommunityEntry[]>([])
  const [communityAccess, setCommunityAccess] = useState<{ viewer: string | null; show: boolean; share: boolean } | null>(null)
  const communityVisible = communityAccess?.viewer === impersonatedUserId && communityAccess.show
  const communitySharing = communityAccess?.viewer === impersonatedUserId && communityAccess.share
  const [dailyMessage, setDailyMessage] = useState('')
  const dailyMessageDirty = useRef(false)
  const [isSavingMessage, setIsSavingMessage] = useState(false)
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null)

  useEffect(() => {
    supabase.from('system_settings').select('value').eq('key', 'yks_vocabulary_program').single()
      .then(r => {
        if (r.data?.value) {
          setVocabText(r.data.value)
        } else {
          setVocabText(defaultVocabularyText)
        }
      })
  }, [])

  const availableDays = useMemo(() => getAvailableDays(vocabText), [vocabText])

  const handleCopyVocab = () => {
    if (!selectedVocabDay) return
    const content = extractDayContent(vocabText, Number(selectedVocabDay))
    if (!content) {
      void fireSwal({ icon: 'warning', title: 'Hata', text: 'Seçilen gün için kelime bulunamadı.' })
      return
    }
    navigator.clipboard.writeText(content).then(() => {
      void fireSwal({
        icon: 'success',
        title: 'Kopyalandı',
        text: `Day ${selectedVocabDay} kelimeleri panoya kopyalandı!`,
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 1500
      })
    })
  }

  useEffect(() => {
    getCurrentUser().then(({ data: { user } }) => {
      if (!user) return

      const targetUid = impersonatedUserId || user.id

      // Existing accounts need one shared read, not an upsert and two serial reads on each visit.
      const metadataName = actualProfileName(user.user_metadata?.display_name, user.user_metadata?.full_name, user.user_metadata?.name)
      void (async () => {
        let { data: profile, error } = await supabase.from('profiles').select('id,role,display_name,email').eq('id', targetUid).maybeSingle()
        if (error) return
        if (!profile && !impersonatedUserId) {
          const created = await supabase.from('profiles').upsert({ id: user.id, email: user.email, display_name: metadataName || 'Kullanıcı' }, { onConflict: 'id', ignoreDuplicates: true }).select('id,role,display_name,email').maybeSingle()
          profile = created.data; error = created.error
          if (error) return
        }
        const profileName = actualProfileName(profile?.display_name)
        const resolved = profileName || (!impersonatedUserId ? metadataName : null)
        setDisplayName(resolved || profileNameLabel(null, profile?.email))
        setShowNameModal(!impersonatedUserId && !resolved)
        if (!impersonatedUserId && !profileName && metadataName) {
          const { error: repairError } = await supabase.from('profiles').update({ display_name: metadataName }).eq('id', user.id)
          if (!repairError) setLeaderboard(prev => prev.map(row => row.user_id === user.id ? { ...row, name: metadataName } : row))
        }
      })()

      supabase.from('exams').select('*').eq('user_id', targetUid).then(r => {
        if (r.data) {
          setExams(r.data)
          // Varsayılan geri sayım sınavı
          const saved = localStorage.getItem('countdown_exam')
          if (saved && r.data.find((e: any) => e.id === saved)) setSelectedCountdownExam(saved)
          else if (r.data.length > 0) setSelectedCountdownExam(r.data[0].id)
        }
      })
      supabase.from('subjects').select('*').eq('user_id', targetUid).then(r => r.data && setSubjects(r.data))
      supabase.from('resources').select('*').eq('user_id', targetUid).then(r => r.data && setResources(r.data))
      supabase.from('pomodoro_settings').select('long_focus_minutes,long_break_minutes,short_focus_minutes,short_break_minutes').eq('user_id', targetUid).single().then(r => {
        if (r.data) setPomSettings(r.data)
      })

      // Bu haftanın oturumları
      const monday = getMonday(new Date())
      const sunday = new Date(monday)
      sunday.setDate(sunday.getDate() + 6)
      sunday.setHours(23, 59, 59, 999)
      // Haftalık plan
      const weekDates = Array.from({ length: 7 }).map((_, i) => {
        const d = new Date(monday)
        d.setDate(d.getDate() + i)
        return localDateStr(d)
      })

      Promise.all([
        findWeeklyPlans(supabase, targetUid, monday),
        supabase.from('video_plan_items').select(`${VIDEO_PLAN_COLUMNS}, resources(name, subject_id, avg_video_duration, subjects(name))`).eq('user_id', targetUid).in('date', weekDates)
      ]).then(async ([wpRes, vpiRes]) => {
        let items: any[] = []
        if (wpRes.data?.length) {
          const { data: pi } = await supabase.from('plan_items').select('*').in('weekly_plan_id', wpRes.data.map(plan => plan.id))
          if (pi) items = [...items, ...pi]
        }
        if (vpiRes.data) {
          const vpis = vpiRes.data.filter((v: any) => !v.completion_week).map((v: any) => {
            const dateObj = new Date(`${v.date}T00:00:00`)
            const dayOfWeek = dateObj.getDay() === 0 ? 7 : dateObj.getDay()
            const res = v.resources || {}
            
            let cleanName = (res?.name || res?.subjects?.name || 'Video').replace(/MEB-AGS|MEB AGS/g, '').trim()
            
            return {
              id: 'vpi_' + v.id,
              weekly_plan_id: 'video',
              day_of_week: dayOfWeek,
              subject_id: res.subject_id || null,
              resource_id: v.resource_id,
              title: `${cleanName} ${v.video_count}`,
              planned_minutes: v.video_count * (res.avg_video_duration || 0),
              sort_order: -1,
              isVideo: true
            }
          })
          items = [...items, ...vpis]
        }
        setWeekPlanItems(items)
      })

      // ── Oturumlar: seri, bu hafta ve dün tek sorguyla ───────────
      // The last 500 sessions cover the streak; this week and yesterday come from the same rows.
      // Only if 500 rows do not reach back far enough is the range fetched on its own.
      const yest = new Date()
      yest.setDate(yest.getDate() - 1)
      const yestStart = new Date(yest)
      yestStart.setHours(0, 0, 0, 0)
      const yestEnd = new Date(yest)
      yestEnd.setHours(23, 59, 59, 999)
      const rangeStart = monday < yestStart ? monday : yestStart
      const sessionColumns = 'subject_id,resource_id,duration_minutes,started_at'
      supabase.from('study_sessions').select(sessionColumns).eq('user_id', targetUid)
        .order('started_at', { ascending: false }).limit(500).then(async r => {
          if (!r.data) return
          const recent = r.data
          const dates = new Set(recent.map((s: any) => sessionLocalDate(s.started_at)))
          let count = 0
          const today = new Date()
          const todayStr = localDateStr(today)
          // Bugün çalışıldıysa bugünden başla, yoksa dünden
          let checkDate = new Date(today)
          if (!dates.has(todayStr)) {
            checkDate.setDate(checkDate.getDate() - 1)
          }
          while (dates.has(localDateStr(checkDate))) {
            count++
            checkDate.setDate(checkDate.getDate() - 1)
          }
          setStreak(count)

          let rows: { subject_id: string | null, resource_id: string | null, duration_minutes: number, started_at: string }[] = recent
          const oldest = recent.at(-1)
          if (recent.length === 500 && oldest && new Date(oldest.started_at) > rangeStart) {
            const ranged = await supabase.from('study_sessions').select(sessionColumns).eq('user_id', targetUid)
              .gte('started_at', rangeStart.toISOString()).lte('started_at', sunday.toISOString())
            if (ranged.data) rows = ranged.data
          }
          const within = (row: { started_at: string }, from: Date, to: Date) => { const time = new Date(row.started_at).getTime(); return time >= from.getTime() && time <= to.getTime() }
          setWeekSessions(rows.filter(row => within(row, monday, sunday)))
          setYesterdaySessions(rows.filter(row => within(row, yestStart, yestEnd)))
        })
    })
  }, [impersonatedUserId])

  useEffect(() => {
    let cancelled = false
    let requestId = 0
    dailyMessageDirty.current = false
    const refresh = async () => {
      const request = ++requestId
      try {
        const { data: { user }, error: authError } = await getCurrentUser()
        if (authError) throw authError
        if (!user || cancelled) return
        const start = new Date()
        start.setHours(0, 0, 0, 0)
        const end = new Date(start)
        end.setDate(end.getDate() + 1)
        const { data, error } = await supabase.rpc('get_dashboard_community', {
          p_viewer_id: impersonatedUserId || user.id, p_start: start.toISOString(), p_end: end.toISOString(),
        })
        if (error) throw error
        const board = communityBoard(data, user.id, actualProfileName(user.user_metadata?.display_name, user.user_metadata?.full_name, user.user_metadata?.name))
        if (cancelled || request !== requestId) return
        setCommunityAccess({ viewer: impersonatedUserId, show: board.show_widget, share: board.share_statistics })
        setLeaderboard(board.entries)
        if (!dailyMessageDirty.current) setDailyMessage(board.daily_message)
      } catch (error) {
        if (cancelled || request !== requestId) return
        // Do not fall back to unfiltered statistics when permissions/settings fail.
        setCommunityAccess(null); setLeaderboard([])
        console.error('Community settings could not be loaded:', error)
      }
    }
    const onFocus = () => { void refresh() }
    const onVisibility = () => { if (document.visibilityState === 'visible') void refresh() }
    const onStorage = (event: StorageEvent) => { if (event.key === 'examtracker-community-updated') void refresh() }
    void refresh()
    const interval = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh() }, 60000)
    window.addEventListener('focus', onFocus)
    window.addEventListener('community-visibility-updated', onFocus)
    window.addEventListener('study-session-saved', onFocus)
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      window.clearInterval(interval)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('community-visibility-updated', onFocus)
      window.removeEventListener('study-session-saved', onFocus)
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [impersonatedUserId])

  // Sınav geri sayımını localstorage'a kaydet
  useEffect(() => {
    if (selectedCountdownExam) localStorage.setItem('countdown_exam', selectedCountdownExam)
  }, [selectedCountdownExam])

  // ─── Hesaplamalar ────────────────────────────────────────────────────────
  const todayDayOfWeek = new Date().getDay()
  const todayIdx = todayDayOfWeek === 0 ? 6 : todayDayOfWeek - 1

  const totalWeekMinutes = weekSessions.reduce((a, s) => a + s.duration_minutes, 0)
  const totalWeekPlannedMinutes = weekPlanItems.reduce((a, p) => a + p.planned_minutes, 0)
  const dayProgress = DAY_LABELS.map((label, i) => {
    const dayDate = new Date(getMonday(new Date()))
    dayDate.setDate(dayDate.getDate() + i)
    const dStr = localDateStr(dayDate)
    const dayNum = i + 1

    const planned = weekPlanItems.filter(p => p.day_of_week === dayNum).reduce((a, p) => a + p.planned_minutes, 0)
    const studied = weekSessions.filter(s => sessionLocalDate(s.started_at) === dStr).reduce((a, s) => a + s.duration_minutes, 0)
    const pct = planned > 0 ? Math.min(100, (studied / planned) * 100) : studied > 0 ? 100 : 0

    return { label, planned, studied, pct, isToday: i === todayIdx }
  })

  const subjectToExamMap = useMemo(() => {
    const m: Record<string, string> = {}
    subjects.forEach(s => { m[s.id] = s.exam_id })
    return m
  }, [subjects])

  const subjectBreakdown = useMemo(() => {
    const acc: Record<string, number> = {}
    weekSessions.forEach(s => { if (s.subject_id) acc[s.subject_id] = (acc[s.subject_id] || 0) + s.duration_minutes })
    return Object.entries(acc)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([subId, mins]) => {
        const sub = subjects.find(s => s.id === subId)
        const ex = exams.find(e => e.id === subjectToExamMap[subId])
        return { subId, name: sub?.name ?? 'Bilinmeyen', mins, examName: ex?.name ?? '', examColor: ex?.color ?? '#94a3b8' }
      })
  }, [weekSessions, subjects, exams, subjectToExamMap])

  // Dün çalışılan unique ders+kaynak kombinasyonları
  const yesterdayReview = useMemo(() => {
    const map: Record<string, { subjectId: string; resourceId: string | null; mins: number }> = {}
    yesterdaySessions.forEach(s => {
      const key = `${s.subject_id}_${s.resource_id ?? 'none'}`
      if (!map[key]) map[key] = { subjectId: s.subject_id, resourceId: s.resource_id, mins: 0 }
      map[key].mins += s.duration_minutes
    })
    return Object.values(map).sort((a, b) => b.mins - a.mins)
  }, [yesterdaySessions])

  // Sınav geri sayım
  const countdownExam = exams.find(e => e.id === selectedCountdownExam)
  const countdownDays = useMemo(() => {
    if (!countdownExam?.exam_date) return null
    const examDate = new Date(countdownExam.exam_date)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    return daysBetween(today, examDate)
  }, [countdownExam])

  // Plan ve study helper fonksiyonları
  const todayDayOfWeekNum = todayDayOfWeek === 0 ? 7 : todayDayOfWeek
  const todayPlanItems = weekPlanItems.filter(p => p.day_of_week === todayDayOfWeekNum)

  const selectedPreset = selectedPomodoro(pomSettings, pomodoro.preferences)
  const preparePomodoro = () => {
    setMode(pomodoroMode(selectedPreset.id))
    resetTimer(selectedPreset.focusMinutes * 60)
    useTimerStore.getState().setBreakSeconds(selectedPreset.breakMinutes * 60)
  }
  const startFromPlan = (item: any) => {
    if (pomodoro.loading || pomodoro.saving) return
    const timer = useTimerStore.getState()
    if (timer.isRunning || timer.startedAt || timer.recovery || timer.phase === 'break') { navigate('/study'); return }
    const sub = subjects.find(s => s.id === item.subject_id)
    if (!sub) return
    setSelExam(sub.exam_id)
    setSelSubject(item.subject_id)
    setSelResource(item.resource_id ?? '')
    preparePomodoro()
    navigate('/study')
  }

  const startQuick = () => {
    if (pomodoro.loading || pomodoro.saving) return
    const timer = useTimerStore.getState()
    if (timer.isRunning || timer.startedAt || timer.recovery || timer.phase === 'break') { navigate('/study'); return }
    if (!quickSubject) return
    setSelExam(quickExam)
    setSelSubject(quickSubject)
    setSelResource(quickResource)
    preparePomodoro()
    navigate('/study')
  }

  const startReview = (subjectId: string, resourceId: string | null) => {
    if (pomodoro.loading || pomodoro.saving) return
    const timer = useTimerStore.getState()
    if (timer.isRunning || timer.startedAt || timer.recovery || timer.phase === 'break') { navigate('/study'); return }
    const sub = subjects.find(s => s.id === subjectId)
    if (!sub) return
    setSelExam(sub.exam_id)
    setSelSubject(subjectId)
    setSelResource(resourceId ?? '')
    preparePomodoro()
    navigate('/study')
  }

  // Haftalık rapor indirme
  const handleExportReport = async (format: 'json' | 'pdf') => {
    setGenerating(true)
    const { data: { user } } = await getCurrentUser()
    if (!user) { setGenerating(false); return }

    const monday = getMonday(new Date())
    const weekStart = localDateStr(monday)
    const { data: plans } = await findWeeklyPlans(supabase, user.id, monday)
    let planItems: any[] = []
    if (plans?.length) { const { data } = await supabase.from('plan_items').select('*, subjects(name), resources(name)').in('weekly_plan_id', plans.map(plan => plan.id)); planItems = data ?? [] }

    const sunday = new Date(monday); sunday.setDate(sunday.getDate() + 6); sunday.setHours(23, 59, 59, 999)
    const { data: sessions } = await supabase.from('study_sessions').select('*, subjects(name), resources(name)').eq('user_id', user.id).gte('started_at', monday.toISOString()).lte('started_at', sunday.toISOString())

    const { data: examsData } = await supabase.from('exam_results').select('*, exams(name, wrong_penalty, point_per_net)').eq('user_id', user.id).gte('created_at', monday.toISOString()).lte('created_at', sunday.toISOString())
    
    let detailsData: any[] = []
    if (examsData && examsData.length > 0) {
      const resultIds = examsData.map(e => e.id)
      const { data: dData } = await supabase.from('exam_result_details').select('*').in('result_id', resultIds)
      detailsData = dData || []
    }

    const totalPlanned = planItems.reduce((s: number, i: any) => s + i.planned_minutes, 0)
    const totalCompleted = (sessions ?? []).reduce((s: number, i: any) => s + i.duration_minutes, 0)
    
    let denemeDurumu = "Bu hafta deneme çözülmedi"
    if (examsData && examsData.length > 0) {
      denemeDurumu = examsData.map(e => {
        const details = detailsData.filter(d => d.result_id === e.id)
        let correct = 0
        let incorrect = 0
        details.forEach(d => { correct += d.correct_count; incorrect += d.incorrect_count })
        
        let net = correct
        const penalty = e.exams?.wrong_penalty
        if (penalty && penalty > 0) {
          net = correct - (incorrect / penalty)
        }
        net = Math.max(0, parseFloat(net.toFixed(2)))
        const points = examHasPoints(exams.find(exam => exam.id === e.exam_id) || e.exams) ? Math.max(0, Number((net * (e.exams?.point_per_net || 1)).toFixed(2))) : null
        
        return `${e.exams?.name || 'Sınav'}: ${correct}D ${incorrect}Y ${net}Net${points !== null ? ` (${points} Puan)` : ''}`
      }).join(' | ')
    }

    const report = {
      hafta: weekStart,
      toplam_planlanan_dk: totalPlanned,
      toplam_calisan_dk: totalCompleted,
      gerceklesme_orani: totalPlanned > 0 ? Math.round((totalCompleted / totalPlanned) * 100) : 0,
      deneme_sinavi_durumu: denemeDurumu,
      plan_maddeleri: planItems.map(i => ({ gun: i.day_of_week, ders: i.subjects?.name ?? '-', kaynak: i.resources?.name ?? '-', planlanan_dk: i.planned_minutes })),
      calisma_kayitlari: (sessions ?? []).map(s => ({ ders: s.subjects?.name ?? '-', kaynak: s.resources?.name ?? '-', tur: s.session_type, sure_dk: s.duration_minutes, tarih: new Date(s.started_at).toLocaleString('tr-TR') })),
    }

    if (format === 'json') {
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = `haftalik-rapor-${weekStart}.json`; a.click(); URL.revokeObjectURL(url)
    } else {
      // PDF — basit HTML to print
      const w = window.open('', '_blank')
      if (w) {
        w.document.write(`<html><head><title>Haftalık Rapor - ${weekStart}</title><style>body{font-family:Inter,sans-serif;padding:40px;color:#0f172a}h1{font-size:20px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #e2e8f0;padding:8px;text-align:left;font-size:13px}th{background:#f8fafc;font-weight:bold}.stat{display:inline-block;margin-right:32px}</style></head><body>`)
        w.document.write(`<h1>📊 Haftalık Rapor — ${weekStart}</h1>`)
        w.document.write(`<div style="margin:16px 0"><span class="stat"><b>Toplam Planlanan:</b> ${Math.floor(totalPlanned / 60)}sa ${totalPlanned % 60}dk</span><span class="stat"><b>Toplam Çalışılan:</b> ${Math.floor(totalCompleted / 60)}sa ${totalCompleted % 60}dk</span><span class="stat"><b>Gerçekleşme:</b> %${report.gerceklesme_orani}</span></div>`)
        w.document.write(`<div style="margin:16px 0; padding:12px; background:#f0f9ff; border-radius:8px;"><b>🎯 Deneme Sınavları:</b> ${denemeDurumu}</div>`)
        w.document.write(`<h2>Çalışma Kayıtları</h2><table><tr><th>Ders</th><th>Kaynak</th><th>Tür</th><th>Süre</th><th>Tarih</th></tr>`)
        report.calisma_kayitlari.forEach(s => {
          const date = new Date(s.tarih).toLocaleDateString('tr-TR')
          w.document.write(`<tr><td>${s.ders}</td><td>${s.kaynak}</td><td>${s.tur}</td><td>${s.sure_dk} dk</td><td>${date}</td></tr>`)
        })
        w.document.write(`</table></body></html>`)
        w.document.close()
        setTimeout(() => w.print(), 500)
      }
    }
    setGenerating(false)
  }

  const quickFilteredSubjects = subjects.filter(s => s.exam_id === quickExam)
  const quickFilteredResources = resources.filter(r => r.subject_id === quickSubject)
  const getSubjectName = (id: string | null) => subjects.find(s => s.id === id)?.name ?? ''
  const getResourceName = (id: string | null) => resources.find(r => r.id === id)?.name ?? ''

  const saveDisplayName = async () => {
    const name = actualProfileName(tempName)
    if (!name || impersonatedUserId) return
    const { data: { user }, error: authError } = await getCurrentUser()
    if (!user || authError) { void fireSwal('Kaydedilemedi', 'Yeniden giriş yapın.', 'error'); return }
    const { error: profileError } = await supabase.from('profiles').update({ display_name: name }).eq('id', user.id).select('id').single()
    if (profileError) { void fireSwal('Ad kaydedilemedi', 'Lütfen tekrar deneyin.', 'error'); return }
    await supabase.auth.updateUser({ data: { display_name: name } })
    setDisplayName(name)
    setLeaderboard(prev => prev.map(row => row.user_id === user.id ? { ...row, name } : row))
    setShowNameModal(false)
  }

  const saveDailyMessage = async () => {
    if (!communityVisible || !communitySharing) return
    setIsSavingMessage(true)
    const targetUid = impersonatedUserId || (await getCurrentUser()).data.user?.id
    if (targetUid) {
      const { error } = await supabase.from('profiles').update({ daily_message: dailyMessage }).eq('id', targetUid).select('id').single()
      if (error) { setIsSavingMessage(false); void fireSwal('Mesaj kaydedilemedi', 'Lütfen tekrar dene.', 'error'); return }
      dailyMessageDirty.current = false
      setLeaderboard(prev => prev.map(p => p.user_id === targetUid ? { ...p, message: dailyMessage } : p))
    }
    setIsSavingMessage(false)
  }

  const buildModel = (): Omit<DashboardModel, 'questions'> => {
    const todayKey = localDateStr(new Date())
    const studiedBySubject: Record<string, number> = {}
    weekSessions.forEach(s => { if (sessionLocalDate(s.started_at) === todayKey) studiedBySubject[s.subject_id ?? ''] = (studiedBySubject[s.subject_id ?? ''] || 0) + s.duration_minutes })
    const studiedRows = allocateStudied(todayPlanItems, studiedBySubject)
    const examColor = (subjectId: string | null) => {
      const exam = exams.find(e => e.id === subjectToExamMap[subjectId ?? ''])
      return { name: exam?.name ?? '', color: exam?.color || examMeta[exam?.name]?.accent || '' }
    }
    const subjectColors = new Map<string, string>()
    subjects.forEach((s, i) => subjectColors.set(s.id, PALETTE[i % PALETTE.length]))
    const busy = pomodoro.loading || pomodoro.saving
    const tasks: PlanTask[] = todayPlanItems.map((p, index) => {
      const exam = examColor(p.subject_id)
      const studied = studiedRows[index]
      return {
        id: p.id, title: getSubjectName(p.subject_id) || p.title || 'Çalışma',
        subtitle: (p.isVideo ? p.title : getResourceName(p.resource_id)) || p.title || exam.name || 'Genel çalışma',
        kind: p.isVideo ? 'Video' : 'Ders', minutes: p.planned_minutes, studied,
        done: p.planned_minutes > 0 && studied >= p.planned_minutes,
        color: subjectColors.get(p.subject_id) || PALETTE[index % PALETTE.length], examName: exam.name,
        disabled: !p.subject_id || busy, start: () => startFromPlan(p),
      }
    })
    const remaining = Math.max(0, totalWeekPlannedMinutes - totalWeekMinutes)
    const daysLeft = 7 - todayIdx
    return {
      name: displayName,
      dateLabel: new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }),
      streak,
      week: { studied: totalWeekMinutes, planned: totalWeekPlannedMinutes, percent: totalWeekPlannedMinutes > 0 ? Math.round(totalWeekMinutes / totalWeekPlannedMinutes * 100) : null, remaining, daysLeft, pace: remaining / daysLeft },
      days: dayProgress, todayIdx, today: dayProgress[todayIdx],
      split: { regular: todayPlanItems.filter(p => !p.isVideo).reduce((sum, p) => sum + p.planned_minutes, 0), video: todayPlanItems.filter(p => p.isVideo).reduce((sum, p) => sum + p.planned_minutes, 0) },
      tasks, nextTask: tasks.find(t => !t.done && !t.disabled) ?? tasks.find(t => !t.done) ?? null,
      subjects: subjectBreakdown.map(s => ({ id: s.subId, name: s.name, mins: s.mins, examName: s.examName, color: subjectColors.get(s.subId) || s.examColor })),
      examTime: exams.map(ex => ({ id: ex.id, name: ex.name, color: ex.color || examMeta[ex.name]?.accent || '#94a3b8', icon: examMeta[ex.name]?.icon || Target, mins: weekSessions.filter(s => subjectToExamMap[s.subject_id] === ex.id).reduce((sum, s) => sum + s.duration_minutes, 0) })),
      countdown: { options: exams.map(e => ({ id: e.id, name: e.name })), value: selectedCountdownExam, set: setSelectedCountdownExam, name: countdownExam?.name ?? '', dateLabel: countdownExam?.exam_date ? new Date(countdownExam.exam_date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : null, days: countdownDays },
      review: yesterdayReview.map((r, i) => ({ key: `${r.subjectId}-${r.resourceId}-${i}`, title: getSubjectName(r.subjectId) || 'Çalışma', subtitle: getResourceName(r.resourceId), mins: r.mins, start: () => startReview(r.subjectId, r.resourceId) })),
      community: { visible: communityVisible, sharing: communitySharing, entries: leaderboard, message: dailyMessage, setMessage: value => { dailyMessageDirty.current = true; setDailyMessage(value) }, save: () => { void saveDailyMessage() }, saving: isSavingMessage, expanded: expandedUserId, toggle: id => setExpandedUserId(current => current === id ? null : id) },
      quick: {
        exams: exams.map(e => ({ id: e.id, name: e.name })), subjects: quickFilteredSubjects.map(s => ({ id: s.id, name: s.name })), resources: quickFilteredResources.map(r => ({ id: r.id, name: r.name })),
        exam: quickExam, subject: quickSubject, resource: quickResource,
        setExam: value => { setQuickExam(value); setQuickSubject(''); setQuickResource('') }, setSubject: value => { setQuickSubject(value); setQuickResource('') }, setResource: setQuickResource,
        presets: pomodoroChoices(pomSettings, pomodoro.preferences).map(preset => ({ id: preset.id, label: pomodoroLabel(preset) })), preset: selectedPreset.id,
        setPreset: value => { void pomodoro.save({ ...pomodoro.preferences, selectedId: value }) }, presetLocked: busy || pomodoro.readOnly,
        error: pomodoro.error || '', disabled: busy, start: startQuick,
      },
      report: { busy: generating, export: format => { void handleExportReport(format) } },
      vocab: { enabled: isAdmin, days: availableDays, value: selectedVocabDay, set: setSelectedVocabDay, copy: handleCopyVocab },
      busy, openPlan: () => navigate('/plan'), openQuestions: () => navigate('/questions'),
    }
  }

  return (
    <div className="dashboard">

      {/* Name Onboarding Modal */}
      {showNameModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl">
            <h2 className="text-lg font-bold text-[#0f172a] mb-2">Hoş Geldin! 👋</h2>
            <p className="text-[13px] text-[#64748b] mb-4">Sana nasıl hitap etmemizi istersin?</p>
            <input
              autoFocus
              type="text"
              value={tempName}
              onChange={e => setTempName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && saveDisplayName()}
              placeholder="Adın veya lakabın..."
              className="w-full h-10 rounded-xl border border-[#e2e8f0] px-3 text-[13px] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 mb-4"
            />
            <button
              onClick={saveDisplayName}
              disabled={!actualProfileName(tempName)}
              className="w-full h-10 rounded-xl bg-[#2563eb] text-white text-[13px] font-bold hover:bg-blue-600 transition-all disabled:opacity-50"
            >
              Kaydet ve Başla
            </button>
          </div>
        </div>
      )}

      <DashboardBento model={{ ...buildModel(), questions }} />
    </div>
  )
}
