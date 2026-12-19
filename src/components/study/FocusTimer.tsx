import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'

interface Props {
  subject: string
  playlist: string | null
  seconds: number
  countUp: boolean
  isBreak: boolean
  active: boolean
  running: boolean
  detail: string
  videoCount?: number | null
  progress: number
  header?: ReactNode
  aside?: ReactNode
  /** Today's progress toward the plan, shown in the ring before a session starts. */
  day?: { percent: number | null; label: string }
  children: ReactNode
}

const RING = 2 * Math.PI * 46

export default function FocusTimer({ subject, playlist, seconds, countUp, isBreak, active, running, detail, videoCount, progress, header, aside, day, children }: Props) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  const clock = countUp || hours > 0
    ? [hours, minutes, seconds % 60]
    : [Math.floor(seconds / 60), seconds % 60]
  return <div className={`study-focus-timer flex min-w-0 flex-1 flex-col items-center justify-center text-center ${active ? 'is-active' : ''} ${running ? 'is-running' : ''}`}>
    <div className="mb-4 flex min-h-12 flex-col items-center justify-center gap-2 px-4">
      <h2 className="max-w-full text-xl font-medium tracking-tight [overflow-wrap:anywhere]">{isBreak ? 'Mola zamanı' : subject || 'Neye odaklanacaksın?'}</h2>
      {!isBreak && playlist && <a href={playlist} target="_blank" rel="noopener noreferrer" className="study-quiet-link inline-flex min-h-7 items-center gap-1.5 rounded text-xs">Oynatma listesi <ExternalLink size={12} /></a>}
      {!active && !isBreak && videoCount != null && <span className="study-video-target flex items-baseline gap-1.5 text-[var(--study-accent)]"><strong className="text-3xl font-semibold tabular-nums">{videoCount}</strong><span className="text-sm font-medium">video</span></span>}
      {!isBreak && header}
      {!header && !active && detail && <span className="text-xs text-[var(--study-muted)]">{detail}</span>}
      {active && !running && <span className="text-xs text-[var(--study-muted)]" role="status">Duraklatıldı</span>}
    </div>
    {(() => {
      // Before a session the ring shows today's progress; during it, the session (or the current hour when counting up).
      const value = active ? (countUp ? (seconds % 3600) / 36 : progress) : day?.percent ?? 0
      const pct = Math.max(0, Math.min(100, value))
      return <div className={`study-ring ${active ? 'is-session' : ''} ${isBreak ? 'is-break' : ''}`}>
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" className="study-ring-track" /><circle cx="50" cy="50" r="46" className="study-ring-fill" style={{ strokeDasharray: RING, strokeDashoffset: RING * (1 - pct / 100) }} /></svg>
        <div className="study-ring-inner">
          <div className={`study-zen-clock font-normal tabular-nums ${clock.length === 3 ? 'has-hours' : ''}`} role="timer" aria-label={isBreak ? 'Mola için kalan süre' : countUp ? 'Çalışılan süre' : 'Kalan süre'}>
            {clock.map((part, index) => <span key={index}>{index > 0 && <span className="study-clock-colon">:</span>}{String(part).padStart(2, '0')}</span>)}
          </div>
          {active
            ? !countUp && <span className="study-ring-caption" role="progressbar" aria-label="Oturum ilerlemesi" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>%{Math.round(pct)}</span>
            : day && <span className="study-ring-caption">{day.label}</span>}
        </div>
      </div>
    })()}
    {!isBreak && aside}
    {children}
  </div>
}
