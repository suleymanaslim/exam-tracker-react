import type { LucideIcon } from 'lucide-react'
import type { CommunityEntry } from '../../lib/communityVisibility'
import type { ProgressDay } from '../DashboardProgress'

export type DesignKey = 'current' | 'klasik' | 'odak' | 'akis' | 'kadran' | 'mozaik'
export const DESIGNS: { key: DesignKey; label: string; hint: string }[] = [
  { key: 'current', label: 'Mevcut', hint: 'Şu anki pano' },
  { key: 'klasik', label: '1 · Klasik', hint: 'Dengeli bento: bugün, hafta, ders haritası' },
  { key: 'odak', label: '2 · Odak', hint: 'Sıradaki görev büyük karoda' },
  { key: 'akis', label: '3 · Gün akışı', hint: 'Bugünün görevleri zaman şeridinde' },
  { key: 'kadran', label: '4 · Kadran', hint: 'Gün tek bir halkada' },
  { key: 'mozaik', label: '5 · Mozaik', hint: 'Yoğun karolar, seri ve rozetler' },
]

export type FeatureKey = 'countdown' | 'today' | 'pace' | 'questions' | 'best' | 'streak'
export const FEATURES: { key: FeatureKey; label: string }[] = [
  { key: 'countdown', label: 'Sınav geri sayımı' },
  { key: 'today', label: 'Bugün çalışılan süre' },
  { key: 'pace', label: 'Haftalık tempo' },
  { key: 'questions', label: 'Bugün çözülen soru' },
  { key: 'best', label: 'Haftanın en verimli günü' },
  { key: 'streak', label: 'Günlük seri' },
]
const FEATURE_KEY = 'dashboard-feature-tile'
export function savedFeature(): FeatureKey {
  try {
    const value = localStorage.getItem(FEATURE_KEY)
    return FEATURES.some(f => f.key === value) ? value as FeatureKey : 'countdown'
  } catch { return 'countdown' }
}
export function saveFeature(key: FeatureKey) {
  try { localStorage.setItem(FEATURE_KEY, key) } catch { /* private mode */ }
}

export interface PlanTask {
  id: string
  title: string
  subtitle: string
  kind: 'Video' | 'Ders'
  minutes: number
  studied: number
  done: boolean
  color: string
  examName: string
  disabled: boolean
  start: () => void
}

export interface QuickStartModel {
  exams: { id: string; name: string }[]
  subjects: { id: string; name: string }[]
  resources: { id: string; name: string }[]
  exam: string
  subject: string
  resource: string
  setExam: (value: string) => void
  setSubject: (value: string) => void
  setResource: (value: string) => void
  presets: { id: string; label: string }[]
  preset: string
  setPreset: (value: string) => void
  presetLocked: boolean
  error: string
  disabled: boolean
  start: () => void
}

export interface DashboardModel {
  name: string
  dateLabel: string
  streak: number
  week: { studied: number; planned: number; percent: number | null; remaining: number; daysLeft: number; pace: number }
  days: ProgressDay[]
  todayIdx: number
  today: ProgressDay
  split: { regular: number; video: number }
  tasks: PlanTask[]
  nextTask: PlanTask | null
  questions: { loading: boolean; error: string; solved: number; target: number; progress: number | null; remaining: number; today: number; retry: () => void }
  subjects: { id: string; name: string; mins: number; examName: string; color: string }[]
  examTime: { id: string; name: string; mins: number; color: string; icon: LucideIcon }[]
  countdown: { options: { id: string; name: string }[]; value: string; set: (id: string) => void; name: string; dateLabel: string | null; days: number | null }
  review: { key: string; title: string; subtitle: string; mins: number; start: () => void }[]
  community: { visible: boolean; sharing: boolean; entries: CommunityEntry[]; message: string; setMessage: (value: string) => void; save: () => void; saving: boolean; expanded: string | null; toggle: (id: string) => void }
  quick: QuickStartModel
  report: { busy: boolean; export: (format: 'json' | 'pdf') => void }
  vocab: { enabled: boolean; days: number[]; value: number | ''; set: (value: number | '') => void; copy: () => void }
  busy: boolean
  openPlan: () => void
  openQuestions: () => void
}

// Muted tones that sit next to the app's blue (#4269a8) without clashing.
export const PALETTE = ['#4269a8', '#3c7a67', '#b6454e', '#b98a3a', '#6b5ca5', '#2f7d95', '#7f9cc8', '#8a6d55']

export function duration(minutes: number) {
  const value = Math.max(0, Math.round(minutes))
  return value >= 60 ? `${Math.floor(value / 60)} sa${value % 60 ? ` ${value % 60} dk` : ''}` : `${value} dk`
}
export function shortDuration(minutes: number) {
  const value = Math.max(0, Math.round(minutes))
  return value >= 60 ? `${Math.floor(value / 60)}s${value % 60 ? ` ${value % 60}d` : ''}` : `${value}d`
}
export function percent(part: number, whole: number) {
  return whole > 0 ? Math.min(100, Math.round(part / whole * 100)) : 0
}
export function greeting(hour = new Date().getHours()) {
  return hour < 6 ? 'İyi geceler' : hour < 12 ? 'Günaydın' : hour < 18 ? 'İyi günler' : 'İyi akşamlar'
}
/** Assigns today's studied minutes to plan rows in order, per subject, so finished rows can be marked. */
export function allocateStudied<T extends { subject_id: string | null; planned_minutes: number }>(items: T[], studiedBySubject: Record<string, number>) {
  const pool = { ...studiedBySubject }
  return items.map(item => {
    const key = item.subject_id ?? ''
    const used = Math.min(pool[key] || 0, Math.max(0, item.planned_minutes))
    pool[key] = (pool[key] || 0) - used
    return used
  })
}

/** Splits weighted items into two rows with similar totals, so a flex "treemap" stays balanced. */
export function treemapRows<T extends { mins: number }>(items: T[]) {
  if (items.length <= 2) return [items]
  const total = items.reduce((s, i) => s + i.mins, 0)
  const rows: T[][] = [[], []]
  let first = 0
  for (const item of items) { if (first < total / 2 && rows[1].length === 0) { rows[0].push(item); first += item.mins } else rows[1].push(item) }
  return rows.filter(r => r.length)
}
