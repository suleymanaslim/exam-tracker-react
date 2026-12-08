import type { InsightMetric, TopicStatus } from '../../lib/examInsights'

export const fmt = (value: number | null | undefined, digits = 2) => value == null ? '—' : value.toLocaleString('tr-TR', { maximumFractionDigits: digits })
export const signed = (value: number | null | undefined) => value == null ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : '±'}${fmt(Math.abs(value))}`
export const pct = (value: number | null | undefined) => value == null ? '—' : `%${Math.round(value * 100)}`
export const shortDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
export const unitLabel = (metric: InsightMetric) => metric === 'points' ? 'puan' : 'net'
export const STATUS_LABEL: Record<TopicStatus, string> = { focus: 'Odaklan', watch: 'Takipte', good: 'İyi gidiyor' }
export const SERIES_COLORS = ['#4269a8', '#d9622b', '#1f8a5b', '#8b5cf6']

/** Five-step accuracy scale shared by the heatmap, chips and legend. */
export const ACCURACY_STEPS = [
  { min: 0.85, bg: '#cdebd8', fg: '#14532d', label: '%85+' },
  { min: 0.75, bg: '#e4f3e0', fg: '#265c2f', label: '%75–84' },
  { min: 0.65, bg: '#fbf0cd', fg: '#6b4e0a', label: '%65–74' },
  { min: 0.5, bg: '#fadccb', fg: '#7c2d12', label: '%50–64' },
  { min: -Infinity, bg: '#f6c9cc', fg: '#7f1d1d', label: '<%50' },
]
export const accuracyStep = (value: number | null | undefined) => value == null ? null : ACCURACY_STEPS.find(step => value >= step.min)!
