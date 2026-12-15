import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowLeftRight, ArrowRightLeft, ArrowUp, Check, RotateCcw, SkipForward, Trash2, Undo2 } from 'lucide-react'
import { isSplitVideo, videoDisplayDate, watchedVideos } from '../../lib/videoWatch'
import type { CalendarVideo } from '../VideoWeekCalendar'

export type { CalendarVideo }
export interface DesignResource { id: string; name: string; subject_id: string; subject_name?: string; avg_video_duration: number; resource_type: string; total_videos: number }
export interface MenuAction { label: string; icon: ReactNode; onSelect: () => void; disabled?: boolean; danger?: boolean }
export interface ResourceRow { resource: DesignResource; watched: number; total: number; remaining: number; remainingMinutes: number; done: boolean; pct: number }

/** Everything a video plan layout needs: the week, the courses and the actions the page already implements. */
export interface VideoDesignProps {
  days: Date[]; items: CalendarVideo[]; resources: DesignResource[]
  selectedDay: number; onSelectDay: (day: number) => void
  color: (subjectId: string) => { dot: string; text: string; bg: string; card: string; border: string }
  resourceRows: ResourceRow[]
  resume: { item: CalendarVideo; resource?: DesignResource }[]
  selectedResId: string | null; onSelectResource: (id: string | null) => void
  onAddResource: () => void
  resourceActions: (resource: DesignResource) => MenuAction[]
  resourceEditor: (resource: DesignResource) => ReactNode
  onAdd: (date: Date, resourceId?: string) => void
  onProgress: (item: CalendarVideo, resource?: DesignResource) => void
  onQuickWatch: (item: CalendarVideo, value: number) => void
  onDelete: (id: string) => void
  onReorder: (item: CalendarVideo, direction: -1 | 1) => void
  onMovePrompt: (item: CalendarVideo) => void
  onMove: (item: CalendarVideo, date: string) => Promise<boolean>
  onCompleteDay: (items: CalendarVideo[]) => void
  onClear: (date: string) => void
  onShift: (date: string) => void
  onSwap: (from: string) => void
  onUnwatch: (item: CalendarVideo) => void
  onUndoCompletion: (item: CalendarVideo) => void
}

export const SHORT_DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
export const LONG_DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']
export function dayKey(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
export function minutes(value: number) {
  const total = Math.max(0, Math.round(value)), hours = Math.floor(total / 60), rest = total % 60
  return hours ? `${hours} sa${rest ? ` ${rest} dk` : ''}` : `${rest} dk`
}
export function cleanName(name?: string | null) { return (name || '').replace(/MEB[-\s]?AGS/gi, '').trim() }

export interface WeekDay { date: Date; key: string; index: number; plans: CalendarVideo[]; count: number; watched: number; minutes: number; isToday: boolean; isPast: boolean }

/** Groups the loaded rows into the seven days of the visible week, in each day's saved order. */
export function useWeek(days: Date[], items: CalendarVideo[], resourcesById: Map<string, DesignResource>) {
  const [today] = useState(() => dayKey(new Date()))
  return useMemo(() => {
    const week: WeekDay[] = days.map((date, index) => {
      const key = dayKey(date)
      const plans = items.filter(item => videoDisplayDate(item) === key).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || a.id.localeCompare(b.id))
      return {
        date, key, index, plans, isToday: key === today, isPast: key < today,
        count: plans.reduce((sum, item) => sum + item.video_count, 0),
        watched: plans.reduce((sum, item) => sum + watchedVideos(item), 0),
        minutes: plans.reduce((sum, item) => sum + item.video_count * (resourcesById.get(item.resource_id)?.avg_video_duration || 0), 0),
      }
    })
    const total = week.reduce((sum, day) => ({ count: sum.count + day.count, watched: sum.watched + day.watched, minutes: sum.minutes + day.minutes }), { count: 0, watched: 0, minutes: 0 })
    const remainingMinutes = week.reduce((sum, day) => sum + day.plans.reduce((value, item) => value + Math.max(0, item.video_count - watchedVideos(item)) * (resourcesById.get(item.resource_id)?.avg_video_duration || 0), 0), 0)
    return { week, total, remainingMinutes, today }
  }, [days, items, resourcesById, today])
}

export function useResourcesById(resources: DesignResource[]) {
  return useMemo(() => new Map(resources.map(resource => [resource.id, resource])), [resources])
}

/** The ⋯ menu of one planned video; the same in every layout. */
export function itemActions(item: CalendarVideo, siblings: CalendarVideo[], props: VideoDesignProps): MenuAction[] {
  const editable = siblings.filter(value => !value.completion_week)
  const index = editable.findIndex(value => value.id === item.id)
  const touched = watchedVideos(item) > 0 || (item.watch_parts_done || 0) > 0
  return [
    ...(item.completion_week ? [{ label: 'Tamamlanmayı geri al', icon: <Undo2 size={15} />, onSelect: () => props.onUndoCompletion(item) }] : []),
    ...(!item.completion_week && touched ? [{ label: 'İzlenmedi yap', icon: <RotateCcw size={15} />, onSelect: () => props.onUnwatch(item) }] : []),
    ...(!item.completion_week ? [
      { label: 'Başka güne taşı…', icon: <ArrowRightLeft size={15} />, onSelect: () => props.onMovePrompt(item) },
      { label: 'Yukarı taşı', icon: <ArrowUp size={15} />, disabled: index <= 0, onSelect: () => props.onReorder(item, -1) },
      { label: 'Aşağı taşı', icon: <ArrowDown size={15} />, disabled: index === editable.length - 1, onSelect: () => props.onReorder(item, 1) },
    ] : []),
    { label: item.completion_week ? 'İzleme kaydını sil' : 'Planı sil', icon: <Trash2 size={15} />, danger: true, onSelect: () => props.onDelete(item.id) },
  ]
}

/** The ⋯ menu of a day. */
export function dayActions(day: WeekDay, props: VideoDesignProps, includeComplete = false): MenuAction[] {
  const editable = day.plans.filter(item => !item.completion_week)
  const pending = editable.some(item => watchedVideos(item) < item.video_count)
  return [
    ...(includeComplete && pending ? [{ label: 'Tümünü izlendi say', icon: <Check size={15} />, onSelect: () => props.onCompleteDay(day.plans) }] : []),
    ...(editable.length ? [{ label: 'Başka günle değiştir…', icon: <ArrowLeftRight size={15} />, onSelect: () => props.onSwap(day.key) }] : []),
    { label: 'Planı 1 gün kaydır', icon: <SkipForward size={15} />, onSelect: () => props.onShift(day.key) },
    ...(day.plans.length ? [{ label: 'Günü temizle', icon: <Trash2 size={15} />, danger: true, onSelect: () => props.onClear(day.key) }] : []),
  ]
}

export function itemProgress(item: CalendarVideo) {
  const split = isSplitVideo(item)
  const units = split ? item.watch_parts_total! : item.video_count
  const current = split ? item.watch_parts_done || 0 : watchedVideos(item)
  return { split, units, current, unit: split ? 'parça' : 'video', done: watchedVideos(item) >= item.video_count, ratio: units ? Math.min(1, current / units) : 0 }
}

