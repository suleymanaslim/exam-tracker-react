import './Study.css'
import { usePomodoroPreferences } from '../lib/usePomodoroPreferences'
import { selectedPomodoro, pomodoroChoices, pomodoroMode } from '../lib/pomodoroPresets'
import { useEffect, useMemo, useRef, useState } from 'react'
import PageHeader from '../components/PageHeader'
import { useNavigate } from 'react-router-dom'
import { supabase, getCurrentUser } from '../lib/supabase'
import { VIDEO_PLAN_COLUMNS } from '../lib/videoPlanData'
import { useTimerStore } from '../lib/timerStore'
import { saveTimerSession } from '../lib/useGlobalTimer'
import { recoveryFor, isCountUp, recordedMinutes, canContinueRecovery } from '../lib/timerRecovery'
import Swal from 'sweetalert2'
import { Plus, Timer } from 'lucide-react'
import { useAdminStore } from '../lib/adminStore'
import FocusReset from '../components/FocusReset'
import { playlistURL } from '../lib/playlist'
import { unlockTimerAlarm, stopTimerAlarm } from '../lib/timerAudio'
import { findWeeklyPlans } from '../lib/weeklyPlanDates'
import { localDayKey } from '../lib/statsPeriod'
import { fetchQuestionPlans, questionPlanError } from '../lib/questionPlanData'
import { openQuestionPlans, isQuestionBacklog } from '../lib/questionPlan'
import type { QuestionPlan as QuestionTask } from '../lib/questionPlan'
import { QuestionSessionHeader, QuestionTally } from '../components/study/QuestionSession'
import { readTally, clearTally, type Tally } from '../lib/questionTally'
import { questionCompletionOptions, readQuestionAnswers, lockQuestionInputs } from '../lib/questionDialogs'
import { timerSaveError, timerSaveWasRejected } from '../lib/timerSaveError'
import { sessionCompletionDialog } from '../lib/sessionCompletionDialog'
import TaskSidebar from '../components/study/TaskSidebar'
import SessionSetup from '../components/study/SessionSetup'
import FocusTimer from '../components/study/FocusTimer'
import TimerControls from '../components/study/TimerControls'
import TimedMockExam from './TimedMockExam'
import { useMockExamStore } from '../lib/mockExamStore'
import ManualSessionDialog from '../components/study/ManualSessionDialog'
import { resourceTag } from '../lib/dayPlanPreview'
import { isCarryOverVideo, isSplitVideo, remainingVideoMinutes } from '../lib/videoWatch'
import type { Exam, Subject, Resource, PomodoroSettings, PlanItem, SessionMode, SelectionSource, TaskRow } from '../components/study/types'

const formatDuration = (minutes: number) => { const value = Math.max(0, Math.round(minutes)); return `${Math.floor(value / 60) ? `${Math.floor(value / 60)} sa ` : ''}${value % 60} dk` }

export default function Study({ mockExam = false }: { mockExam?: boolean }) {
  const mockActive = useMockExamStore(state => state.active)
  const navigate = useNavigate()
  const { impersonatedUserId } = useAdminStore()
  const pomodoro = usePomodoroPreferences()
  // ── UI-only state ──────────────────────────────────────────────────
  const [todayKey, setTodayKey] = useState(() => localDayKey(new Date()))
  const [userId, setUserId] = useState<string | null>(null)
  const [exams, setExams] = useState<Exam[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [resources, setResources] = useState<Resource[]>([])
  const [settings, setSettings] = useState<PomodoroSettings>({
    long_focus_minutes: 50, long_break_minutes: 10,
    short_focus_minutes: 25, short_break_minutes: 5
  })
  const [questionPlans, setQuestionPlans] = useState<QuestionTask[]>([])
  const [questionError, setQuestionError] = useState('')
  const [todayPlan, setTodayPlan] = useState<PlanItem[]>([])
  const [pomodoroCount, setPomodoroCount] = useState(2)
  const [todaySessions, setTodaySessions] = useState<any[]>([])
  const [selectionSource, setSelectionSource] = useState<SelectionSource>(() => useTimerStore.getState().selSubject ? 'free' : 'plan')
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [recentSubjects, setRecentSubjects] = useState<{ owner: string | null; ids: string[] }>({ owner: null, ids: [] })
  const [advancingPart, setAdvancingPart] = useState<string | null>(null)

  // Manuel Oturum Modal State
  const [showManualModal, setShowManualModal] = useState(false)
  const [sessionTally, setSessionTally] = useState<Tally>({ correct: 0, wrong: 0 })
  const [taskSheetOpen, setTaskSheetOpen] = useState(false)
  const [manualExamId, setManualExamId] = useState('')
  const [manualSubjectId, setManualSubjectId] = useState('')
  const [manualDuration, setManualDuration] = useState<number | ''>(45)
  const [manualDate, setManualDate] = useState<string>(() => localDayKey(new Date()))
  const [manualNote, setManualNote] = useState('')
  const [manualSaving, setManualSaving] = useState(false)

  // ── Global timer store ─────────────────────────────────────────────
  const {
    isRunning,
    secondsLeft,
    totalSeconds,
    startedAt,
    mode,
    phase,
    selExam,
    selSubject,
    selResource,
    ownerId,
    recovery,
    questionPlanId,
    sessionId,
    isFinishing,
    startQuestions,
    returnToStudy,
    pauseTimer,
    focusSeconds: storedFocusSeconds,
    setSecondsLeft,
    setTotalSeconds,
    setMode,
    setSelExam,
    setSelSubject,
    setSelResource,
    setBreakSeconds,
    resetTimer,
  } = useTimerStore()

  // Reclassify overdue goals when a long-lived tab crosses into a new day.
  useEffect(() => {
    const refreshDay = () => setTodayKey(localDayKey(new Date()))
    const interval = window.setInterval(refreshDay, 60000)
    window.addEventListener('focus', refreshDay)
    document.addEventListener('visibilitychange', refreshDay)
    return () => { window.clearInterval(interval); window.removeEventListener('focus', refreshDay); document.removeEventListener('visibilitychange', refreshDay) }
  }, [])

  // ── Data loading ───────────────────────────────────────────────────
  const loadTodaySessions = async (uid: string) => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const end = new Date(start)
    end.setDate(end.getDate() + 1)
    const { data } = await supabase.from('study_sessions').select('*')
      .eq('user_id', uid).gte('started_at', start.toISOString()).lt('started_at', end.toISOString()).order('started_at', { ascending: false })
    if (data) setTodaySessions(data)
  }

  useEffect(() => {
    getCurrentUser().then(({ data: { user } }) => {
      if (user) {
        const targetUid = impersonatedUserId || user.id
        setUserId(targetUid)
        supabase.from('exams').select('id,name,color').eq('user_id', targetUid).then(r => { if (r.data) setExams(r.data) })
        supabase.from('subjects').select('id,exam_id,name').eq('user_id', targetUid).then(r => { if (r.data) setSubjects(r.data) })
        supabase.from('resources').select('id,subject_id,name,resource_type,url,total_videos').eq('user_id', targetUid).then(r => { if (r.data) setResources(r.data) })
        supabase.from('pomodoro_settings').select('long_focus_minutes,long_break_minutes,short_focus_minutes,short_break_minutes').eq('user_id', targetUid).single().then(r => { if (r.data) setSettings(r.data) })

        const today = new Date()
        const dayOfWeek = today.getDay() === 0 ? 7 : today.getDay()
        const todayStr = localDayKey(today)
        
        Promise.all([
          findWeeklyPlans(supabase, targetUid, today),
          supabase.from('video_plan_items').select(`${VIDEO_PLAN_COLUMNS}, resources(name, subject_id, avg_video_duration, subjects(name))`).eq('user_id', targetUid).eq('date', todayStr),
          // Yarım kalan parçalı videolar sonraki günlerde de çalışma listesinde görünür.
          supabase.from('video_plan_items').select(`${VIDEO_PLAN_COLUMNS}, resources(name, subject_id, avg_video_duration, subjects(name))`).eq('user_id', targetUid)
            .lt('date', todayStr).gt('watch_parts_total', 1).is('completion_week', null).order('date')
        ]).then(async ([wp, vpiRes, carryRes]) => {
          let items: any[] = []
          if (wp.data?.length) {
            const { data: pi } = await supabase.from('plan_items').select('*').in('weekly_plan_id', wp.data.map(plan => plan.id)).eq('day_of_week', dayOfWeek).order('sort_order')
            if (pi) items = [...items, ...pi]
          }
          const carried = (carryRes.data || []).filter(v => isCarryOverVideo(v, todayStr)).map(v => ({ ...v, carryOver: true }))
          if (vpiRes.data || carried.length) {
            const vpis = [...carried, ...(vpiRes.data || [])].map((v: any) => {
              const res = (v as any).resources || {}
              let cleanName = (res?.name || res?.subjects?.name || 'Video').replace(/MEB-AGS|MEB AGS/g, '').trim()
              
              return {
                id: 'vpi_' + v.id,
                weekly_plan_id: 'video',
                day_of_week: dayOfWeek,
                subject_id: res.subject_id || null,
                resource_id: v.resource_id,
                // Aynı dersin iki kaynağı (ör. konu anlatımı ve soru videoları) listede ayırt edilsin.
                resource_name: res?.name ? cleanName : null,
                title: `${cleanName} ${v.video_count}`,
                video_count: v.video_count,
                watched_count: v.watched_count || 0,
                is_completed: v.is_completed || false,
                watch_parts_total: v.watch_parts_total || 1,
                watch_parts_done: v.watch_parts_done || 0,
                carryOver: !!v.carryOver,
                planned_date: v.date,
                video_item_id: v.id,
                planned_minutes: remainingVideoMinutes(v, res.avg_video_duration || 0),
                sort_order: -1,
                isVideo: true
              }
            })
            items = [...vpis, ...items]
          }
          setTodayPlan(items)
        })

        loadTodaySessions(targetUid)
      }
    })
  }, [impersonatedUserId, todayKey])

  useEffect(() => {
    const refresh = () => { if (userId) void loadTodaySessions(userId) }
    window.addEventListener('study-session-saved', refresh)
    return () => window.removeEventListener('study-session-saved', refresh)
  }, [userId, todayKey])

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    const refresh = async () => {
      try {
        const tasks = await fetchQuestionPlans(userId)
        if (!cancelled) { setQuestionPlans(openQuestionPlans(tasks, localDayKey(new Date()))); setQuestionError('') }
      } catch (error) {
        if (!cancelled) { setQuestionPlans([]); setQuestionError(questionPlanError(error as { code?: string })) }
      }
    }
    setQuestionPlans([])
    void refresh()
    window.addEventListener('study-session-saved', refresh)
    window.addEventListener('question-data-changed', refresh)
    return () => { cancelled = true; window.removeEventListener('study-session-saved', refresh)
      window.removeEventListener('question-data-changed', refresh) }
  }, [userId, todayKey])

  const selectedPreset = selectedPomodoro(settings, pomodoro.preferences)
  const presetMode = pomodoroMode(selectedPreset.id)
  // Preferences apply only to the next idle timer. Active/paused sessions and
  // recovery keep the focus and break durations captured when they started.
  const focusMinutes = mode === 'manual' ? settings.long_focus_minutes * pomodoroCount : selectedPreset.focusMinutes
  const focusSeconds = isCountUp(mode) ? 0 : focusMinutes * 60
  useEffect(() => {
    if (pomodoro.loading || !ownerId || ownerId !== userId || isRunning || startedAt || recovery || isFinishing || phase === 'break') return
    if ((mode === 'pomodoro_long' || mode === 'pomodoro_short') && mode !== presetMode) setMode(presetMode)
    setBreakSeconds(selectedPreset.breakMinutes * 60)
    setSecondsLeft(focusSeconds)
    setTotalSeconds(focusSeconds)
  }, [pomodoro.loading, presetMode, selectedPreset.breakMinutes, mode, focusSeconds, ownerId, userId, isRunning, startedAt, recovery, isFinishing, phase, setMode, setBreakSeconds, setSecondsLeft, setTotalSeconds])

  // ── Toggle timer ───────────────────────────────────────────────────
  const toggleTimer = () => {
    const current = useTimerStore.getState()
    if ((!current.startedAt && current.phase === 'focus' && (pomodoro.loading || pomodoro.saving)) || mockActive || !current.selSubject || !userId || current.ownerId !== userId || current.recovery || current.isFinishing) return
    if (current.isRunning) current.pauseTimer()
    else {
      unlockTimerAlarm()
      const task = mode === 'questions' && selectionSource === 'plan' ? questionPlans.find(item => item.id === selectedTaskId) : null
      if (!current.startedAt && task?.subject_id && task.subjects?.exam_id) {
        current.startQuestions({ examId: task.subjects.exam_id, subjectId: task.subject_id, resourceId: task.resource_id, planId: task.id, target: task.target_questions, note: task.note, date: task.date })
      } else current.startTimer()
    }
  }

  const handleReset = async () => {
    const current = useTimerStore.getState()
    if (current.ownerId !== userId || current.recovery || current.isFinishing) return
    if (current.startedAt) {
      const result = await Swal.fire({ title: 'Oturumu sıfırla?', text: 'Bu oturumun süresi kaydedilmeyecek.', width: 380, customClass: { popup: 'study-save-dialog' }, showCancelButton: true, confirmButtonText: 'Sıfırla', cancelButtonText: 'Vazgeç' })
      if (!result.isConfirmed) return
    }
    const state = useTimerStore.getState()
    if (state.ownerId !== current.ownerId || state.sessionId !== current.sessionId) return
    clearTally(current.sessionId)
    resetTimer(isCountUp(mode) ? 0 : storedFocusSeconds || focusSeconds)
  }

  const skipBreak = () => {
    useTimerStore.getState().finishBreak()
  }

  const endEarly = async () => {
    const timer = useTimerStore.getState()
    if (!timer.startedAt || timer.recovery || timer.isFinishing || timer.ownerId !== userId) return
    if (mode === 'questions') {
      const timer = useTimerStore.getState()
      const wasRunning = timer.isRunning
      timer.pauseTimer()
      const current = useTimerStore.getState()
      if (!current.ownerId) return
      const session = recoveryFor({ ...current, ownerId: current.ownerId, startedAt: current.startedAt?.toISOString() || null }, Date.now())
      if (!session) return
      if (session.durationMinutes <= 0) { void Swal.fire('Henüz süre yok', 'En az bir saniye çalıştıktan sonra kaydedebilirsin.', 'info'); if (wasRunning) current.startTimer(); return }
      useTimerStore.setState({ isFinishing: true })
      const tally = readTally(session.id)
      let saveUncertain = false
      const result = await Swal.fire(sessionCompletionDialog({
        ...questionCompletionOptions(tally.correct + tally.wrong ? String(tally.correct + tally.wrong) : '', tally.correct + tally.wrong ? tally.correct : undefined, tally.correct + tally.wrong ? tally.wrong : undefined, false, session.questionTarget, { boundNote: session.questionPlanNote, ownerId: session.ownerId, subjectId: session.subjectId }), title: 'Kaç soru çözdün?',
        width: 420,
        showLoaderOnConfirm: true,
        preConfirm: async value => {
          if (useTimerStore.getState().ownerId !== session.ownerId || useTimerStore.getState().sessionId !== session.id) return false
          const pending = useTimerStore.getState().recovery
          const answers = pending?.id === session.id && pending.solvedQuestions != null ? { solved_questions: pending.solvedQuestions, correct_questions: pending.correctQuestions ?? null, wrong_questions: pending.wrongQuestions ?? null, note: pending.questionNote ?? null } : readQuestionAnswers(value)
          if (!answers) return false
          const completed = { ...session, solvedQuestions: answers.solved_questions, correctQuestions: answers.correct_questions, wrongQuestions: answers.wrong_questions, questionNote: answers.note }
          // Persist the frozen count and UUID before sending, including network failures/reloads.
          useTimerStore.setState({ recovery: { ...completed, reason: 'save-failed', saveRejected: false } })
          lockQuestionInputs()
          try { await saveTimerSession(completed); return completed }
          catch (error) {
            console.error('Question timer save failed:', error)
            saveUncertain ||= !timerSaveWasRejected(error)
            if (useTimerStore.getState().ownerId === session.ownerId && useTimerStore.getState().recovery?.id === session.id) {
              useTimerStore.setState({ recovery: { ...completed, reason: 'save-failed', saveRejected: !saveUncertain } })
            }
            Swal.showValidationMessage(timerSaveError(error, true))
            return false
          }
        },
      }, () => canContinueRecovery(useTimerStore.getState().recovery)))
      const state = useTimerStore.getState()
      if (state.ownerId !== session.ownerId || state.sessionId !== session.id) return
      useTimerStore.setState({ isFinishing: false })
      if (result.isConfirmed) {
        clearTally(session.id)
        state.resetTimer(0)
        void Swal.fire({ title: `${result.value.solvedQuestions} soru kaydedildi`, icon: 'success', width: 380, customClass: { popup: 'study-save-dialog' }, timer: 1500, showConfirmButton: false })
      } else if (result.isDenied) { clearTally(session.id); state.resetTimer(0) }
      else if (result.dismiss === Swal.DismissReason.cancel) {
        if (state.recovery) state.continueRecovery()
        else state.startTimer()
      } else if (!state.recovery && wasRunning) state.startTimer()
      return
    }
    const wasRunning = timer.isRunning
    timer.pauseTimer()
    const current = useTimerStore.getState()
    if (!current.ownerId) return
    const session = recoveryFor({ ...current, ownerId: current.ownerId, startedAt: current.startedAt?.toISOString() || null }, Date.now())
    if (!session) return
    const canSave = session.durationMinutes > 0 && (session.mode === 'stopwatch' || session.durationMinutes >= 1)
    const durationLabel = `${recordedMinutes(session.durationMinutes)} dk`
    useTimerStore.setState({ isFinishing: true })
    let saveUncertain = false
    const result = await Swal.fire(sessionCompletionDialog({
      title: 'Oturumu tamamla',
      text: canSave ? `${selectedSubject?.name || 'Çalışma'} · ${durationLabel}` : 'Bir dakikadan kısa süre kaydedilmeyecek.',
      width: 380,
      showLoaderOnConfirm: true,
      preConfirm: async () => {
        const state = useTimerStore.getState()
        if (state.ownerId !== session.ownerId || state.sessionId !== session.id) return false
        // Freeze the UUID and duration before sending so retries cannot count twice.
        useTimerStore.setState({ recovery: { ...session, reason: 'save-failed', saveRejected: false } })
        try { await saveTimerSession(session); return true }
        catch (error) {
          console.error('Timer save failed:', error)
          saveUncertain ||= !timerSaveWasRejected(error)
          if (useTimerStore.getState().ownerId === session.ownerId && useTimerStore.getState().recovery?.id === session.id) {
            useTimerStore.setState({ recovery: { ...session, reason: 'save-failed', saveRejected: !saveUncertain } })
          }
          Swal.showValidationMessage(timerSaveError(error))
          return false
        }
      },
    }, () => canContinueRecovery(useTimerStore.getState().recovery)))
    const state = useTimerStore.getState()
    if (state.ownerId !== session.ownerId || state.sessionId !== session.id) return
    useTimerStore.setState({ isFinishing: false })
    if (result.isConfirmed) {
      state.resetTimer(current.focusSeconds)
      void Swal.fire({ title: canSave ? 'Oturum kaydedildi' : 'Oturum bitirildi', icon: 'success', width: 380, customClass: { popup: 'study-save-dialog' }, timer: 1500, showConfirmButton: false })
    } else if (result.isDenied) state.resetTimer(current.focusSeconds)
    else if (result.dismiss === Swal.DismissReason.cancel) {
      if (state.recovery) state.continueRecovery()
      else state.startTimer()
    } else if (!state.recovery && wasRunning) state.startTimer()
  }

  const handleSaveManualSession = async () => {
    if (!userId) return
    if (!manualExamId || !manualSubjectId) {
      Swal.fire({ icon: 'warning', title: 'Eksik Bilgi', text: 'Lütfen sınav ve ders seçin.', confirmButtonColor: '#4269a8' })
      return
    }
    if (!manualDuration || !Number.isInteger(Number(manualDuration)) || Number(manualDuration) <= 0) {
      Swal.fire({ icon: 'warning', title: 'Geçersiz Süre', text: 'Lütfen dakika olarak pozitif bir tam sayı girin.', confirmButtonColor: '#4269a8' })
      return
    }

    setManualSaving(true)

    try {
      const baseDate = manualDate ? new Date(manualDate + 'T12:00:00') : new Date()
      const durationMins = Number(manualDuration)
      const startDate = new Date(baseDate.getTime() - durationMins * 60000)

      const { error } = await supabase.from('study_sessions').insert({
        user_id: userId,
        subject_id: manualSubjectId,
        resource_id: null,
        session_type: 'manual',
        started_at: startDate.toISOString(),
        ended_at: baseDate.toISOString(),
        duration_minutes: durationMins,
        note: manualNote.trim() || null,
        is_edited: false
      })

      if (error) {
        console.error('Manual session insert error:', error)
        Swal.fire({ icon: 'error', title: 'Hata', text: 'Oturum eklenirken bir hata oluştu.', confirmButtonColor: '#ef4444' })
      } else {
        Swal.fire({
          icon: 'success',
          title: 'Başarılı',
          text: `${durationMins} dakikalık oturum kaydedildi!`,
          timer: 2000,
          showConfirmButton: false
        })
        loadTodaySessions(userId)
        // Reset modal form
        setShowManualModal(false)
        setManualExamId('')
        setManualSubjectId('')
        setManualDuration(45)
        setManualDate(localDayKey(new Date()))
        setManualNote('')
      }
    } catch (err) {
      console.error(err)
      Swal.fire({ icon: 'error', title: 'Hata', text: 'Bir hata oluştu.', confirmButtonColor: '#ef4444' })
    } finally {
      setManualSaving(false)
    }
  }

  const recentKey = userId ? `study-recent-subjects:${userId}` : ''
  const recentSubjectIds = useMemo(() => {
    if (recentSubjects.owner === userId) return recentSubjects.ids
    if (!recentKey) return []
    try { const stored = JSON.parse(localStorage.getItem(recentKey) || '[]'); return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : [] } catch { return [] }
  }, [recentKey, recentSubjects, userId])
  const rememberSubject = (id: string) => {
    if (!id || !recentKey) return
    const ids = [id, ...recentSubjectIds.filter(item => item !== id)].slice(0, 5)
    setRecentSubjects({ owner: userId, ids })
    try { localStorage.setItem(recentKey, JSON.stringify(ids)) } catch { /* Kısayollar yalnızca bu oturumda kalır. */ }
  }

  // Parçalı videoda bir parçayı tamamlandı olarak işaretler (Video Planı ile aynı RPC).
  const advanceVideoPart = async (taskId: string) => {
    const item = todayPlan.find(task => task.id === taskId)
    if (!item?.video_item_id || !item.watch_parts_total || item.watch_parts_total < 2 || advancingPart || ownerId !== userId) return
    const total = item.watch_parts_total, done = Math.min(total, (item.watch_parts_done || 0) + 1)
    if (done === total) {
      const confirm = await Swal.fire({ title: 'Video tamamlandı mı?', text: 'Son parçayı işaretliyorsun. Video bu haftanın pazartesisine 1 izlenen video olarak kaydedilir ve kilitlenir.', icon: 'question', width: 400, customClass: { popup: 'study-save-dialog' }, showCancelButton: true, confirmButtonText: 'Tamamlandı', cancelButtonText: 'Vazgeç' })
      if (!confirm.isConfirmed) return
    }
    setAdvancingPart(taskId)
    const { data, error } = await supabase.rpc('set_video_watch_parts', { p_item_id: item.video_item_id, p_total: total, p_done: done }).single()
    setAdvancingPart(null)
    if (error || !data) { void Swal.fire({ icon: 'error', title: 'Kaydedilemedi', text: 'Parça ilerlemesi kaydedilemedi. Tekrar deneyin.', width: 380, customClass: { popup: 'study-save-dialog' } }); return }
    const saved = data as { watch_parts_done: number; is_completed: boolean; watched_count: number }
    setTodayPlan(current => current.flatMap(task => {
      if (task.id !== taskId) return [task]
      if (task.carryOver && saved.is_completed) return []
      const left = { ...task, watch_parts_done: saved.watch_parts_done, is_completed: saved.is_completed, watched_count: saved.watched_count }
      return [{ ...left, planned_minutes: Math.round(task.planned_minutes * (total - saved.watch_parts_done) / Math.max(1, total - (task.watch_parts_done || 0))) }]
    }))
    void Swal.fire({ icon: 'success', title: saved.is_completed ? 'Video tamamlandı' : `${saved.watch_parts_done}/${total} parça izlendi`, toast: true, position: 'top-end', timer: 1800, showConfirmButton: false })
  }

  const loadPlanItem = (item: PlanItem) => {
    const current = useTimerStore.getState()
    if (current.isRunning || current.startedAt || current.recovery || current.isFinishing || current.phase === 'break' || current.ownerId !== userId) return
    if (!item.subject_id) return
    const sub = subjects.find(s => s.id === item.subject_id)
    if (!sub) return
    if (current.mode === 'questions' && !returnToStudy()) return
    setSelectionSource('plan')
    setSelectedTaskId(item.id)
    setSelExam(sub.exam_id)
    setSelSubject(item.subject_id)
    setSelResource(item.resource_id ?? '')
  }

  // ── Derived values ─────────────────────────────────────────────────
  const playlistResources = resources.filter(resource => resource.subject_id === selSubject && resource.resource_type === 'video_ders' && playlistURL(resource.url))

  const progress = totalSeconds > 0 ? ((totalSeconds - secondsLeft) / totalSeconds) * 100 : 0

  const isTimerActive = isRunning || !!startedAt || phase === 'break' || !!recovery


  // Mola teması
  const isBreak = phase === 'break'
  const selectedSubject = subjects.find(subject => subject.id === selSubject)
  const selectedResource = resources.find(resource => resource.id === selResource)
  const selectedPlanTask = selectionSource === 'plan' ? todayPlan.find(item => item.id === selectedTaskId) : null
  const selectedSplit = !!selectedPlanTask && (selectedPlanTask.watch_parts_total || 1) > 1 && selectedPlanTask.video_count === 1
  const selectedVideoCount = mode !== 'questions' && !selectedSplit ? selectedPlanTask?.video_count ?? null : null
  const activePlaylistURL = playlistURL(selectedResource?.url)
  const changeMode = (nextMode: SessionMode) => {
    const current = useTimerStore.getState()
    if (isTimerActive || current.isFinishing || current.ownerId !== userId) return
    if (current.mode === 'questions' && nextMode === presetMode && current.previousStudyMode !== 'stopwatch') returnToStudy()
    else setMode(nextMode)
    if (nextMode === 'questions') { setSelectionSource('free'); setSelectedTaskId(null); setSelResource('') }
  }
  const choosePreset = async (id: string) => {
    const current = useTimerStore.getState()
    if (current.isRunning || current.startedAt || current.recovery || current.isFinishing || current.phase === 'break' || current.ownerId !== userId) return
    if (await pomodoro.save({ ...pomodoro.preferences, selectedId: id })) {
      const latest = useTimerStore.getState()
      if (latest.ownerId === userId && !latest.isRunning && !latest.startedAt && !latest.recovery && latest.phase === 'focus') setMode(pomodoroMode(id))
    }
  }
  const changeSource = (source: SelectionSource) => {
    if (isTimerActive || isFinishing || source === selectionSource) return
    setSelectionSource(source)
    setSelectedTaskId(null)
    if (source === 'plan') { setSelSubject(''); setSelResource('') }
  }
  const selectQuestion = (id: string) => {
    const task = questionPlans.find(item => item.id === id)
    if (mockActive || !task?.subject_id || !task.subjects?.exam_id || isTimerActive || isFinishing || ownerId !== userId) return
    setSelectionSource('plan'); setSelectedTaskId(id)
    stopTimerAlarm(); unlockTimerAlarm()
    startQuestions({ examId: task.subjects.exam_id, subjectId: task.subject_id, resourceId: task.resource_id, planId: task.id, target: task.target_questions, note: task.note, date: task.date })
  }
  const todayTotals = useMemo(() => {
    const subjects = new Map<string | null, number>(), resources = new Map<string, number>()
    let total = 0
    for (const session of todaySessions) {
      const minutes = Number(session.duration_minutes || 0)
      subjects.set(session.subject_id, (subjects.get(session.subject_id) || 0) + minutes)
      const key = `${session.subject_id}|${session.resource_id}`
      resources.set(key, (resources.get(key) || 0) + minutes)
      total += minutes
    }
    return { subjects, resources, total }
  }, [todaySessions])
  const subjectsById = useMemo(() => new Map(subjects.map(subject => [subject.id, subject])), [subjects])
  const subjectNames = useMemo(() => new Map(subjects.map(subject => [subject.id, subject.name])), [subjects])
  const taskRows = useMemo<TaskRow[]>(() => todayPlan.map(item => {
    const studied = item.resource_id ? todayTotals.resources.get(`${item.subject_id}|${item.resource_id}`) || 0 : todayTotals.subjects.get(item.subject_id) || 0
    const videoCount = item.video_count
    const isVideo = videoCount != null
    const split = isVideo && isSplitVideo({ video_count: videoCount, watch_parts_total: item.watch_parts_total })
    const partsTotal = item.watch_parts_total || 1, partsDone = item.watch_parts_done || 0
    const plannedOn = item.carryOver && item.planned_date ? new Date(`${item.planned_date}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) : ''
    const detail = split
      ? `${partsDone}/${partsTotal} parça izlendi${partsDone < partsTotal ? ` · kalan ${partsTotal - partsDone} parça` : ''}${item.planned_minutes > 0 && partsDone < partsTotal ? ` · ≈${formatDuration(item.planned_minutes)}` : ''}${plannedOn ? ` · ${plannedOn} planı` : ''}`
      : isVideo
      ? `${videoCount} video${item.watched_count ? ` · ${item.watched_count} izlendi` : ''}`
      : item.planned_minutes > 0 ? `${formatDuration(item.planned_minutes)} plan` : 'Günlük plan'
    const done = isVideo
      ? (videoCount > 0 && (item.watched_count || 0) >= videoCount) || !!item.is_completed
      : item.planned_minutes > 0 && studied >= item.planned_minutes
    return {
      id: item.id, name: subjectsById.get(item.subject_id || '')?.name || 'Çalışma', detail,
      tag: isVideo ? resourceTag(item.resource_name, subjectsById.get(item.subject_id || '')?.name) : null,
      todayMinutes: Math.round(todayTotals.subjects.get(item.subject_id) || 0), kind: isVideo ? 'video' : 'study', done,
      parts: split ? { done: partsDone, total: partsTotal } : null, carryOver: !!item.carryOver,
      disabled: !item.subject_id || !subjectsById.has(item.subject_id) || ownerId !== userId,
    }
  }), [todayPlan, todayTotals, subjectsById, ownerId, userId])
  // Plan mode starts ready: the first unfinished task of the day is picked once, so Başlat works right away.
  const autoPicked = useRef('')
  useEffect(() => {
    if (autoPicked.current === todayKey || selectionSource !== 'plan' || selSubject || mode === 'questions' || isTimerActive || isFinishing || recovery || ownerId !== userId || !subjects.length) return
    const next = taskRows.find(row => !row.done && !row.disabled)
    if (!next) return
    const item = todayPlan.find(task => task.id === next.id)
    if (!item) return
    autoPicked.current = todayKey
    loadPlanItem(item)
  })
  const questionRows = useMemo<TaskRow[]>(() => questionPlans.map(task => ({ id: task.id, name: task.subjects?.name || 'Ders kaldırıldı', detail: `${task.note ? `${task.note} · ` : ''}${task.solved_questions} / ${task.target_questions} soru${task.period === 'week' ? ' · Haftalık' : task.date < todayKey ? ' · Bekleyen' : ''}${isQuestionBacklog(task, todayKey) ? ` · ${new Date(`${task.date}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}` : ''}`, todayMinutes: Math.round(todayTotals.subjects.get(task.subject_id) || 0), kind: 'questions', backlog: isQuestionBacklog(task, todayKey), done: task.target_questions != null && task.solved_questions >= task.target_questions, disabled: !task.subject_id || !task.subjects?.exam_id || ownerId !== userId || !!questionError })), [questionPlans, todayKey, todayTotals, ownerId, userId, questionError])
  const activeQuestion = questionPlans.find(task => task.id === (questionPlanId || selectedTaskId))
  const timerDetail = mode === 'questions'
    ? activeQuestion ? `${activeQuestion.note ? `${activeQuestion.note} · ` : ''}${activeQuestion.solved_questions} / ${activeQuestion.target_questions} soru` : 'Ek soru çözümü'
    : selectedSplit && selectedPlanTask ? `Parçalı video · ${selectedPlanTask.watch_parts_done || 0}/${selectedPlanTask.watch_parts_total} parça izlendi`
    : selectedVideoCount != null ? '' : mode === 'manual' ? `${focusMinutes} dk kesintisiz odak` : ''
  const savedTodayMinutes = todayTotals.total
  const plannedTodayMinutes = todayPlan.reduce((sum, item) => sum + Math.max(0, item.planned_minutes || 0), 0)
  const dayPercent = plannedTodayMinutes > 0 ? Math.min(100, Math.round(savedTodayMinutes / plannedTodayMinutes * 100)) : null
  const dayRing = { percent: dayPercent, label: dayPercent === null ? `bugün ${formatDuration(savedTodayMinutes)}` : `bugün %${dayPercent} · ${formatDuration(savedTodayMinutes)}` }

  return (
    <div className={`study-page ${(mockExam ? !!mockActive : isTimerActive) ? 'is-zen' : ''}`}>
      <PageHeader icon={Timer} className="study-header" title="Çalışma alanı" meta={savedTodayMinutes > 0 ? `Bugün ${formatDuration(savedTodayMinutes)} çalıştın` : 'Bugünkü planından bir görevle başla'}>
        {!mockExam && !isTimerActive && <>
          <FocusReset onOpen={() => { stopTimerAlarm(); if (isRunning && phase === 'focus') pauseTimer() }} />
          <button type="button" className="page-btn" onClick={() => setShowManualModal(true)}><Plus size={15} /> Çalışma ekle</button>
        </>}
      </PageHeader>

      {recovery && <div className="study-recovery-banner flex flex-wrap items-center justify-between gap-2" role="status"><span>Önceki oturumun onay bekliyor.</span><button type="button" className="study-utility" onClick={() => useTimerStore.setState({ recovery: { ...recovery } })}>Oturumu değerlendir</button></div>}

      <div className={`study-workspace ${(mockExam ? !!mockActive : isTimerActive) ? 'is-focus' : ''}`}>
        <TaskSidebar key={`${userId}:${todayKey}`} userId={userId} todayKey={todayKey} subjectNames={subjectNames} tasks={taskRows} questions={questionRows} selectedId={questionPlanId || selectedTaskId} todayDuration={formatDuration(savedTodayMinutes)} busy={mockExam ? !!mockActive : isTimerActive} error={questionError}
          sheetOpen={taskSheetOpen} onCloseSheet={() => setTaskSheetOpen(false)}
          onSelectTask={id => { const item = todayPlan.find(task => task.id === id); if (item) { setTaskSheetOpen(false); loadPlanItem(item); if (mockExam) navigate('/study') } }} onAdvancePart={id => void advanceVideoPart(id)} advancingPartId={advancingPart} onSelectQuestion={id => { setTaskSheetOpen(false); selectQuestion(id); if (mockExam) navigate('/study') }} />
        <section className="study-focus-panel flex min-w-0 flex-col" aria-label={mockExam ? 'Deneme oturumu' : mode === 'questions' ? 'Soru çözümü' : 'Odak oturumu'}>
          {mockExam ? <TimedMockExam userId={userId} exams={exams} subjects={subjects} /> : <>
          {!isTimerActive && <SessionSetup mode={mode} source={selectionSource} examId={selExam} subjectId={selSubject} resourceId={selResource} exams={exams} subjects={subjects} playlists={playlistResources} settings={settings} blocks={pomodoroCount} presets={pomodoroChoices(settings, pomodoro.preferences)} selectedPresetId={selectedPreset.id} presetBusy={pomodoro.loading || pomodoro.saving || pomodoro.readOnly} presetError={pomodoro.error} onPreset={id => void choosePreset(id)} recentSubjectIds={recentSubjectIds} questionTaskCount={questionPlans.length}
            onOpenTasks={() => setTaskSheetOpen(true)}
            onSource={changeSource} onTimedMockExam={() => navigate('/timed-mock-exam')} onMode={changeMode}
            onExam={id => { setSelExam(id); setSelSubject(''); setSelResource(''); setSelectedTaskId(null) }}
            onSubject={id => { setSelSubject(id); setSelResource(''); setSelectedTaskId(null); rememberSubject(id) }}
            onResource={setSelResource} onBlocks={setPomodoroCount} onSetting={(key, value) => setSettings(current => ({ ...current, [key]: value }))} />}
          <FocusTimer header={mode === 'questions' && (isTimerActive || selSubject) ? <QuestionSessionHeader note={activeQuestion?.note || null} solved={activeQuestion?.solved_questions ?? null} target={activeQuestion?.target_questions ?? null} period={activeQuestion?.period || null} session={isTimerActive ? sessionTally.correct + sessionTally.wrong : 0} /> : undefined}
            aside={mode === 'questions' && isTimerActive && sessionId ? <QuestionTally key={sessionId} sessionId={sessionId} disabled={isFinishing} onChange={setSessionTally} /> : undefined}
            subject={selectedSubject?.name || ''} playlist={activePlaylistURL} seconds={secondsLeft} countUp={isCountUp(mode)} isBreak={isBreak} active={isTimerActive} running={isRunning} detail={timerDetail} videoCount={selectedVideoCount} progress={progress} day={dayRing}>
            <TimerControls running={isRunning} started={!!startedAt} isBreak={isBreak} saving={isFinishing}
              disabled={(!isTimerActive && (pomodoro.loading || pomodoro.saving)) || !!mockActive || !selSubject || !userId || ownerId !== userId || !!recovery || isFinishing || (mode === 'questions' && !!questionError)}
              onToggle={toggleTimer} onFinish={() => void endEarly()} onReset={() => void handleReset()} onSkipBreak={skipBreak} />
            {!selSubject && !isTimerActive && selectionSource !== 'plan' && <p className="mt-2 text-xs text-[var(--study-muted)]">Başlamak için ders seç.</p>}
          </FocusTimer>
          {isTimerActive && !isRunning && !isBreak && !recovery && <div className="study-paused-utility flex justify-center pb-4">
            <FocusReset onOpen={stopTimerAlarm} />
          </div>}
          </>}
        </section>
      </div>
      {showManualModal && <ManualSessionDialog exams={exams} subjects={subjects} examId={manualExamId} subjectId={manualSubjectId} duration={manualDuration} date={manualDate} note={manualNote} saving={manualSaving}
        onExam={id => { setManualExamId(id); setManualSubjectId('') }} onSubject={setManualSubjectId} onDuration={setManualDuration} onDate={setManualDate} onNote={setManualNote}
        onSave={() => void handleSaveManualSession()} onClose={() => setShowManualModal(false)} />}
    </div>
  )
}
