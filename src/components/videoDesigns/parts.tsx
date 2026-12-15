import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { itemProgress } from './shared'
import type { CalendarVideo } from './shared'

/** One-tap marking: a dot per video (or part); long rows fall back to a bar with +1. */
export function WatchTrack({ item, name, onQuickWatch, disabled = false, max = 6, size = 'md' }: { item: CalendarVideo; name: string; onQuickWatch: (item: CalendarVideo, value: number) => void; disabled?: boolean; max?: number; size?: 'md' | 'lg' }) {
  if (item.completion_week) return <span className="vd-locked" title="Tamamlanan parçalı video bu haftanın pazartesisine kaydedildi."><Lock size={12} aria-hidden="true" /> Pzt’ye kaydedildi</span>
  const { units, current, unit, ratio } = itemProgress(item)
  if (units > max) return <span className={`vd-track vd-track-${size}`}>
    <span className="vd-mini" aria-hidden="true"><i style={{ width: `${ratio * 100}%` }} /></span>
    <small>{current}/{units}</small>
    <button type="button" className="vd-plus" data-print-remove disabled={disabled || current >= units} aria-label={`${name}: bir ${unit} daha izlendi`} onClick={event => { event.stopPropagation(); onQuickWatch(item, current + 1) }}>+1</button>
  </span>
  return <span className={`vd-dots vd-dots-${size}`} role="group" aria-label={`${name} hızlı işaretle`}>
    {Array.from({ length: units }, (_, i) => i + 1).map(step => <button key={step} type="button" data-print-keep className={step <= current ? 'is-on' : ''} disabled={disabled} aria-pressed={step <= current}
      aria-label={`${name}: ${step === current ? `${step}. ${unit} izlenmedi yap` : `${step}/${units} ${unit} izlendi`}`} title={step === current ? 'Geri al' : `${step}/${units} ${unit}`}
      onClick={event => { event.stopPropagation(); onQuickWatch(item, step === current ? step - 1 : step) }}><i /></button>)}
  </span>
}

/** A ring for day or course progress. */
export function Ring({ value, size = 38, stroke = 4, color = '#3c806a', children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const radius = (size - stroke) / 2, length = 2 * Math.PI * radius
  return <span className="vd-ring" style={{ width: size, height: size }}>
    <svg width={size} height={size} aria-hidden="true"><circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#e3e9f1" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - Math.max(0, Math.min(1, value)))} transform={`rotate(-90 ${size / 2} ${size / 2})`} /></svg>
    {children && <span>{children}</span>}
  </span>
}
