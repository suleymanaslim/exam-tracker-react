import { useState } from 'react'
import { Check, ChevronDown, Plus, PlayCircle } from 'lucide-react'
import VideoActionMenu from '../VideoActionMenu'
import { videoCardNames, videoWatchLabel } from '../../lib/videoPresentation'
import { videoPartLabel } from '../../lib/videoWatch'
import { LONG_DAYS, SHORT_DAYS, cleanName, dayActions, itemActions, itemProgress, minutes, useResourcesById, useWeek } from './shared'
import type { VideoDesignProps } from './shared'
import { Ring, WatchTrack } from './parts'

/** B: the whole week as one readable list, day under day; courses are chips across the top. */
export default function AgendaDesign(props: VideoDesignProps) {
  const { days, items, resources, color, resourceRows, selectedResId, onSelectResource } = props
  const byId = useResourcesById(resources)
  const { week, total, remainingMinutes } = useWeek(days, items, byId)
  const [opened, setOpened] = useState<Set<string>>(() => new Set())

  return <div className="vd vd-agenda">
    <section className="vd-chips" aria-label="Dersler">
      <div className="vd-chips-head"><h2>Dersler</h2><span>{total.watched}/{total.count} video bu hafta · kalan {minutes(remainingMinutes)}</span><button type="button" className="vd-primary" onClick={props.onAddResource}><Plus size={14} /> Ekle</button></div>
      <div className="vd-chips-row">
        {props.resume.slice(0, 1).map(({ item, resource }) => <button key={item.id} type="button" className="vd-chip vd-chip-resume" onClick={() => props.onProgress(item, resource)}>
          <PlayCircle size={18} aria-hidden="true" /><span><strong>Kaldığın yerden</strong><small>{cleanName(resource?.name)} · {videoPartLabel(item)}</small></span></button>)}
        {resourceRows.map(row => {
          const palette = color(row.resource.subject_id), selected = selectedResId === row.resource.id
          return <div key={row.resource.id} className={`vd-chip ${selected ? 'is-selected' : ''}`}>
            <button type="button" aria-pressed={selected} onClick={() => onSelectResource(selected ? null : row.resource.id)}>
              <Ring value={row.pct / 100} size={30} stroke={3.5} color={row.done ? '#3c806a' : palette.dot} />
              <span><strong>{cleanName(row.resource.name)}</strong><small>{row.watched}/{row.total} · {row.done ? 'bitti' : `kalan ${minutes(row.remainingMinutes)}`}</small></span>
            </button>
            <VideoActionMenu label={`${cleanName(row.resource.name)} işlemleri`} actions={props.resourceActions(row.resource)} />
            {props.resourceEditor(row.resource)}
          </div>
        })}
      </div>
    </section>

    <ol className="vd-agenda-list">
      {week.map(day => {
        const complete = day.count > 0 && day.watched >= day.count
        const collapsed = day.isPast && complete && !opened.has(day.key)
        return <li key={day.key} className={`vd-agenda-day ${day.isToday ? 'is-today' : ''} ${day.isPast ? 'is-past' : ''} ${complete ? 'is-done' : ''}`} aria-label={`${LONG_DAYS[day.index]} videoları`}>
          <div className="vd-date"><span>{SHORT_DAYS[day.index]}</span><strong>{day.date.getDate()}</strong>{day.isToday && <em>Bugün</em>}</div>
          <div className="vd-agenda-body">
            <header>
              <span className="vd-agenda-title">{day.count ? <><b>{day.count} video</b> · {minutes(day.minutes)}</> : 'Plan yok'}</span>
              {day.count > 0 && <span className="vd-bar" title={`${day.watched}/${day.count} izlendi`}><i style={{ width: `${day.watched / day.count * 100}%` }} /></span>}
              {day.count > 0 && <small>{complete ? <><Check size={12} /> tamam</> : `${day.watched}/${day.count}`}</small>}
              {collapsed && <button type="button" className="vd-link" onClick={() => setOpened(value => new Set(value).add(day.key))}>Göster <ChevronDown size={13} /></button>}
              <VideoActionMenu label={`${LONG_DAYS[day.index]} işlemleri`} actions={dayActions(day, props, true)} />
            </header>
            {!collapsed && <ul className="vd-lines">
              {day.plans.map(item => {
                const resource = byId.get(item.resource_id)
                const names = videoCardNames(resource?.subject_name || '', resource?.name || '')
                const palette = color(resource?.subject_id || item.resource_id)
                const progress = itemProgress(item)
                return <li key={item.id} data-video-id={item.id} className={`vd-line ${progress.done ? 'is-done' : ''} ${item.completion_week ? 'is-locked' : ''}`}>
                  <button type="button" className="vd-line-open" disabled={!!item.completion_week || !resource} aria-label={`${resource?.name || names.label} izleme ilerlemesi`} onClick={() => props.onProgress(item, resource)} />
                  <i className="vd-dot" style={{ background: palette.dot }} aria-hidden="true" />
                  <span className="vd-line-name"><strong style={{ color: palette.text }}>{names.label}</strong>{names.resource && <span>{names.resource}</span>}</span>
                  <span className="vd-line-meta">{item.video_count} video · {minutes(item.video_count * (resource?.avg_video_duration || 0))}<small>{videoWatchLabel(item)}</small></span>
                  <span className="vd-line-track"><WatchTrack item={item} name={names.label} onQuickWatch={props.onQuickWatch} disabled={!resource} /></span>
                  <span className="vd-line-menu"><VideoActionMenu label={`${resource?.name || names.label} seçenekleri`} actions={itemActions(item, day.plans, props)} /></span>
                </li>
              })}
              <li><button type="button" className="vd-add vd-add-inline" onClick={() => props.onAdd(day.date)}><Plus size={14} /> Video ekle</button></li>
            </ul>}
          </div>
        </li>
      })}
    </ol>
  </div>
}
