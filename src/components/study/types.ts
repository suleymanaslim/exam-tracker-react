export type SessionMode = 'pomodoro_long' | 'pomodoro_short' | 'manual' | 'stopwatch' | 'questions'
export type SelectionSource = 'plan' | 'free'

export interface Exam { id: string; name: string; color: string }
export interface Subject { id: string; exam_id: string; name: string }
export interface Resource { id: string; subject_id: string; name: string; resource_type: string; url: string | null; total_videos?: number | null }
export interface PomodoroSettings {
  long_focus_minutes: number
  long_break_minutes: number
  short_focus_minutes: number
  short_break_minutes: number
}
export interface PlanItem {
  id: string
  subject_id: string | null
  resource_id: string | null
  resource_name?: string | null
  title: string | null
  planned_minutes: number
  video_count?: number
  watched_count?: number
  is_completed?: boolean
  /** Parçalı izlenen tek video (2–4 parça). */
  watch_parts_total?: number
  watch_parts_done?: number
  /** Önceki günlerden devreden, yarım kalmış parçalı video. */
  carryOver?: boolean
  planned_date?: string | null
  video_item_id?: string
}
export interface TaskRow {
  id: string
  name: string
  detail: string
  /** Kısa kaynak etiketi; aynı dersin farklı kaynaklarını ayırır. */
  tag?: string | null
  todayMinutes: number
  backlog?: boolean
  kind: 'video' | 'study' | 'questions'
  /** Parçalı videoda izlenen/toplam parça; "parça tamamlandı" düğmesi için. */
  parts?: { done: number; total: number } | null
  carryOver?: boolean
  done: boolean
  disabled: boolean
}
