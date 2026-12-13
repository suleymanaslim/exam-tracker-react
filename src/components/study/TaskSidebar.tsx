import { useEffect, useRef, useState } from 'react'
import { BookOpen, BookOpenCheck, CalendarDays, Check, CheckCheck, ChevronLeft, ChevronRight, Clock3, ExternalLink, History, Loader2, Video, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { MAX_DAY_OFFSET, dayPlanTitle, minutesText, shiftDayKey } from '../../lib/dayPlanPreview'
import { fetchDayPlanPreview } from '../../lib/dayPlanPreviewData'
import type { DayPlanPreview, PreviewRow } from '../../lib/dayPlanPreview'
import TaskAccordionGroup from './TaskAccordionGroup'
import type { TaskRow } from './types'

interface Props {
  tasks: TaskRow[]
  questions: TaskRow[]
  selectedId: string | null
  todayDuration: string
  busy: boolean
  error: string
  onSelectTask: (id: string) => void
  onSelectQuestion: (id: string) => void
  /** Phones show the list as a bottom sheet; on wider screens these do nothing. */
  sheetOpen?: boolean
  onCloseSheet?: () => void
  onAdvancePart?: (id: string) => void
  advancingPartId?: string | null
  userId?: string | null
  todayKey?: string
  subjectNames?: Map<string, string>
}

function PreviewItem({ row }: { row: PreviewRow }) {
  const Icon = row.kind === 'questions' ? BookOpenCheck : row.kind === 'video' ? Video : BookOpen
  return <li className={`study-task-row is-preview flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2.5 ${row.kind === 'questions' ? 'is-question' : ''}`}>
    <Icon size={16} className="mt-0.5 shrink-0 study-task-icon" />
    <span className="min-w-0 flex-1">
      <span className="study-task-name block text-[13px] font-medium leading-5">{row.name}</span>
      {row.tag && <span className="study-task-tag" title={row.tag}>{row.tag}</span>}
      <span className="mt-1 block text-[11px] leading-4 text-[var(--study-muted)]">{row.detail}</span>
    </span>
  </li>
}

function VideoTask({ task, selected, onClick, onAdvance, advancing }: { task: TaskRow; selected: boolean; onClick: () => void; onAdvance?: () => void; advancing: boolean }) {
  if (!task.parts || task.done || !onAdvance) return <TaskButton task={task} selected={selected} onClick={onClick} />
  const { done, total } = task.parts
  return <div className="study-video-task">
    <TaskButton task={task} selected={selected} onClick={onClick} />
    <div className="study-part-bar" aria-hidden="true">{Array.from({ length: total }, (_, i) => <span key={i} className={i < done ? 'is-done' : ''} />)}</div>
    <button type="button" className="study-part-button" disabled={task.disabled || advancing} onClick={onAdvance} aria-label={`${task.name}: ${done + 1}. parçayı izlendi olarak işaretle`}>
      {advancing ? <Loader2 size={13} className="animate-spin" /> : <CheckCheck size={13} />} {done + 1 === total ? 'Son parçayı bitirdim' : `${done + 1}. parçayı bitirdim`}
    </button>
  </div>
}

function TaskButton({ task, selected, onClick }: { task: TaskRow; selected: boolean; onClick: () => void }) {
  const Icon = task.kind === 'questions' ? BookOpenCheck : task.kind === 'video' ? Video : BookOpen
  return <button type="button" disabled={task.disabled} aria-pressed={selected} onClick={onClick} className={`study-task-row group flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2.5 text-left transition-colors duration-200 ${selected ? 'is-selected' : ''} ${task.kind === 'questions' ? 'is-question' : ''}`}>
    <Icon size={16} className="mt-0.5 shrink-0 study-task-icon" />
    <span className="min-w-0 flex-1">
      <span className="flex items-start justify-between gap-2"><span className="study-task-name text-[13px] font-medium leading-5" title={task.name}>{task.name}</span>{task.done && <span className="study-task-complete inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full" role="img" aria-label="Hedef tamamlandı" title="Hedef tamamlandı"><Check size={19} strokeWidth={2.75} aria-hidden="true" /></span>}</span>
      {task.tag && <span className="study-task-tag" title={task.tag}>{task.tag}</span>}
      <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-4 text-[var(--study-muted)]">
        <span className="tabular-nums">{task.detail}</span><span aria-hidden="true">·</span><span className="tabular-nums" title="Bu derste bugün, tüm kaynaklarda çalışılan süre">Bugün {task.todayMinutes} dk</span>
      </span>
    </span>
  </button>
}

export default function TaskSidebar({ tasks, questions, selectedId, todayDuration, busy, error, onSelectTask, onSelectQuestion, onAdvancePart, advancingPartId, userId, todayKey, subjectNames, sheetOpen = false, onCloseSheet }: Props) {
  const videos = tasks.filter(task => task.kind === 'video' && !task.carryOver)
  const carried = tasks.filter(task => task.kind === 'video' && task.carryOver)
  const currentQuestions = questions.filter(task => !task.backlog)
  const previousQuestions = questions.filter(task => task.backlog)
  const weekly = tasks.filter(task => task.kind === 'study')
  // İleri günler yalnızca önizlenir; sayaç bugünün görevleriyle çalışır.
  const [offset, setOffset] = useState(0)
  const [preview, setPreview] = useState<{ key: string; data: DayPlanPreview | null; error: string } | null>(null)
  const canBrowse = !!userId && !!todayKey
  const dayKey = canBrowse && offset > 0 ? shiftDayKey(todayKey, offset) : ''
  const previewKey = `${userId}|${dayKey}`
  const shown = offset > 0 && preview?.key === previewKey ? preview : null
  const sheetRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (sheetOpen) sheetRef.current?.querySelector<HTMLElement>('[data-sheet-close]')?.focus()
  }, [sheetOpen])
  useEffect(() => {
    if (!dayKey || !userId) return
    let cancelled = false
    fetchDayPlanPreview(userId, dayKey, subjectNames || new Map())
      .then(data => { if (!cancelled) setPreview({ key: previewKey, data, error: '' }) })
      .catch(() => { if (!cancelled) setPreview({ key: previewKey, data: null, error: 'Plan yüklenemedi. Lütfen tekrar deneyin.' }) })
    return () => { cancelled = true }
  }, [dayKey, userId, subjectNames, previewKey])
  const title = dayPlanTitle(offset, dayKey)
  const empty = shown?.data && !shown.data.videos.length && !shown.data.weekly.length && !shown.data.questions.length
  return <>{sheetOpen && <div className="study-sheet-backdrop" aria-hidden="true" onClick={onCloseSheet} />}<aside ref={sheetRef} className={`study-task-sidebar ${sheetOpen ? 'is-sheet-open' : ''}`} aria-label={title} aria-hidden={busy} inert={busy}
    onKeyDown={event => { if (event.key === 'Escape' && sheetOpen) onCloseSheet?.() }}>
    <div className="study-sidebar-inner flex h-full min-h-0 flex-col">
      <div className="study-sheet-handle" aria-hidden="true" />
      <div className="flex items-center justify-between gap-1 px-5 pt-5">
        {canBrowse && <button type="button" className="study-quiet-link study-day-nav study-icon-button rounded-md" onClick={() => setOffset(value => Math.max(0, value - 1))} disabled={offset === 0} aria-label="Önceki gün" title="Önceki gün"><ChevronLeft size={16} /></button>}
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight" aria-live="polite">{title}</h2>
        {canBrowse && <button type="button" className="study-quiet-link study-day-nav study-icon-button rounded-md" onClick={() => setOffset(value => Math.min(MAX_DAY_OFFSET, value + 1))} disabled={offset >= MAX_DAY_OFFSET} aria-label="Sonraki gün" title="Sonraki gün"><ChevronRight size={16} /></button>}
        <Link to="/plan" className="study-quiet-link study-icon-button rounded-md" aria-label="Haftalık planı düzenle" title="Planı düzenle"><ExternalLink size={14} /></Link>
        {onCloseSheet && <button type="button" className="study-quiet-link study-icon-button study-phone-only rounded-md" aria-label="Görev listesini kapat" onClick={onCloseSheet} data-sheet-close><X size={16} /></button>}
      </div>
      {offset > 0 ? <>
        <div className="mx-5 mb-4 mt-3 flex items-center justify-between gap-3 border-b border-[var(--study-line)] pb-4">
          <span className="flex items-center gap-1.5 text-xs text-[var(--study-muted)]"><CalendarDays size={13} /> {shown?.data?.plannedMinutes ? `Planlanan ≈${minutesText(shown.data.plannedMinutes)}` : 'Önizleme'}</span>
          <button type="button" className="study-quiet-link rounded-md px-2 py-1 text-xs font-medium" onClick={() => setOffset(0)}>Bugüne dön</button>
        </div>
        <div className="study-task-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
          {!shown && <p className="px-2 pt-2 text-xs leading-5 text-[var(--study-muted)]" role="status">Plan yükleniyor…</p>}
          {shown?.error && <p className="px-2 pt-2 text-xs leading-5 text-[var(--study-muted)]" role="status">{shown.error}</p>}
          {shown?.data && <>
            {([['Video görevleri', shown.data.videos, <Video size={14} key="v" />], ['Haftalık görevler', shown.data.weekly, <CalendarDays size={14} key="w" />], ['Soru görevleri', shown.data.questions, <BookOpenCheck size={14} key="q" />]] as const)
              .filter(([, rows]) => rows.length > 0)
              .map(([label, rows, icon]) => <TaskAccordionGroup key={label} title={label} count={rows.length} icon={icon}>
                <ul className="m-0 list-none p-0">{rows.map(row => <PreviewItem key={row.id} row={row} />)}</ul>
              </TaskAccordionGroup>)}
            {empty && <p className="px-2 pt-2 text-xs leading-5 text-[var(--study-muted)]">Bu gün için planlanmış görev yok.</p>}
            {!empty && <p className="px-2 pt-3 text-[11px] leading-4 text-[var(--study-muted)]">Önizleme: sayaç bugünün görevleriyle çalışır.</p>}
          </>}
        </div>
      </> : <>
      <div className="mx-5 mb-4 mt-3 flex items-center justify-between gap-3 border-b border-[var(--study-line)] pb-4">
        <span className="flex items-center gap-1.5 text-xs text-[var(--study-muted)]"><Clock3 size={13} /> Bugün çalışılan</span>
        <strong className="whitespace-nowrap text-xs font-medium tabular-nums">{todayDuration}</strong>
      </div>
      <div className="study-task-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
        {carried.length > 0 && <TaskAccordionGroup title="Devam eden videolar" count={carried.length} icon={<History size={14} />}>
          {carried.map(task => <VideoTask key={task.id} task={task} selected={selectedId === task.id} onClick={() => onSelectTask(task.id)} onAdvance={onAdvancePart ? () => onAdvancePart(task.id) : undefined} advancing={advancingPartId === task.id} />)}
        </TaskAccordionGroup>}
        <TaskAccordionGroup title="Video görevleri" count={videos.length} icon={<Video size={14} />}>
          {videos.map(task => <VideoTask key={task.id} task={task} selected={selectedId === task.id} onClick={() => onSelectTask(task.id)} onAdvance={onAdvancePart ? () => onAdvancePart(task.id) : undefined} advancing={advancingPartId === task.id} />)}
        </TaskAccordionGroup>
        <TaskAccordionGroup title="Haftalık görevler" count={weekly.length} icon={<CalendarDays size={14} />}>
          {weekly.map(task => <TaskButton key={task.id} task={task} selected={selectedId === task.id} onClick={() => onSelectTask(task.id)} />)}
        </TaskAccordionGroup>
        <TaskAccordionGroup title="Soru görevleri" count={currentQuestions.length} icon={<BookOpenCheck size={14} />}>
          {currentQuestions.map(task => <TaskButton key={task.id} task={task} selected={selectedId === task.id} onClick={() => onSelectQuestion(task.id)} />)}
        </TaskAccordionGroup>
        {previousQuestions.length > 0 && <TaskAccordionGroup title="Önceki haftalardan kalanlar" count={previousQuestions.length} icon={<History size={14} />} defaultExpanded={false} unmountWhenClosed>
          {previousQuestions.map(task => <TaskButton key={task.id} task={task} selected={selectedId === task.id} onClick={() => onSelectQuestion(task.id)} />)}
        </TaskAccordionGroup>}
        {tasks.length === 0 && currentQuestions.length === 0 && !error && <p className="px-2 pt-2 text-xs leading-5 text-[var(--study-muted)]">Bugün için planlanmış görev yok.</p>}
        {error && <p className="px-2 pt-2 text-xs leading-5 text-[var(--study-muted)]" role="status">{error}</p>}
      </div>
      </>}
    </div>
  </aside></>
}
