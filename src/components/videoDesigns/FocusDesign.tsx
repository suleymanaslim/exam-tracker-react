import { useState } from 'react'
import { CalendarDays, CheckCheck, Columns3, Plus, PlayCircle } from 'lucide-react'
import VideoActionMenu from '../VideoActionMenu'
import { videoCardNames, videoWatchLabel } from '../../lib/videoPresentation'
import { videoPartLabel } from '../../lib/videoWatch'
import { LONG_DAYS, SHORT_DAYS, cleanName, dayActions, itemActions, itemProgress, minutes, useResourcesById, useWeek } from './shared'
import type { VideoDesignProps } from './shared'
import { Ring, WatchTrack } from './parts'
import ResourceList from './ResourceList'
import WeekBoard from './WeekBoard'

type View = 'day' | 'week'
const VIEW_KEY = 'video-plan-view'
function savedView(): View { try { return localStorage.getItem(VIEW_KEY) === 'week' ? 'week' : 'day' } catch { return 'day' } }

/** The selected day as the main surface (Günlük), or the whole week as seven columns (Haftalık), in one style. */
export default function FocusDesign(props: VideoDesignProps) {
  const { days, items, resources, selectedDay, onSelectDay, color } = props
  const byId = useResourcesById(resources)
  const { week, total, remainingMinutes } = useWeek(days, items, byId)
  const day = week[selectedDay] || week[0]
  const pending = day.plans.some(item => !item.completion_week && !itemProgress(item).done)
  const [view, setViewState] = useState<View>(savedView)
  const setView = (value: View) => { setViewState(value); try { localStorage.setItem(VIEW_KEY, value) } catch { /* private mode */ } }

  return <div className="vd vd-focus">
    <section className="vd-focus-summary" aria-label="Haftanın özeti">
      <Ring value={total.count ? total.watched / total.count : 0} size={52} stroke={5}><b>{total.count ? Math.round(total.watched / total.count * 100) : 0}%</b></Ring>
      <div><strong>{total.watched}/{total.count} video izlendi</strong><span>Bu hafta {minutes(total.minutes)} · kalan {minutes(remainingMinutes)}</span></div>
      {props.resume.slice(0, 2).map(({ item, resource }) => <button key={item.id} type="button" className="vd-resume" onClick={() => props.onProgress(item, resource)}>
        <PlayCircle size={16} aria-hidden="true" /><span><small>Kaldığın yerden</small>{cleanName(resource?.name) || 'Video'}</span><b>{videoPartLabel(item)}</b></button>)}
      <div className="vd-view" role="group" aria-label="Görünüm">
        <button type="button" aria-pressed={view === 'day'} onClick={() => setView('day')}><CalendarDays size={15} /> Günlük</button>
        <button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')}><Columns3 size={15} /> Haftalık</button>
      </div>
    </section>

    {view === 'week' && <>
      <WeekBoard props={props} week={week} byId={byId} onOpenDay={index => { onSelectDay(index); setView('day') }} />
      <ResourceList {...props} title="Dersler" layout="grid" />
    </>}
    {view === 'day' && <>

    <nav className="vd-strip" aria-label="Hafta günleri">
      {week.map(value => <button key={value.key} type="button" aria-pressed={value.index === selectedDay} aria-current={value.isToday ? 'date' : undefined}
        className={`${value.isToday ? 'is-today' : ''} ${value.count && value.watched >= value.count ? 'is-done' : ''}`} onClick={() => onSelectDay(value.index)}>
        <span>{SHORT_DAYS[value.index]}</span><strong>{value.date.getDate()}</strong>
        <i aria-hidden="true"><em style={{ width: value.count ? `${value.watched / value.count * 100}%` : 0 }} /></i>
        <small>{value.count ? `${value.watched}/${value.count}` : '—'}</small>
      </button>)}
    </nav>

    <div className="vd-focus-main">
      <section className="vd-day" aria-label={`${LONG_DAYS[day.index]} videoları`}>
        <header className="vd-day-head">
          <div>
            <h2>{LONG_DAYS[day.index]}, {day.date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}{day.isToday && <span className="vd-badge">Bugün</span>}</h2>
            <p>{day.count ? `${day.count} video · ${minutes(day.minutes)} · ${day.watched} izlendi` : 'Bu güne video planlanmadı'}</p>
          </div>
          {pending && <button type="button" className="vd-ghost" onClick={() => props.onCompleteDay(day.plans)}><CheckCheck size={15} /> Tümü izlendi</button>}
          <VideoActionMenu label={`${LONG_DAYS[day.index]} işlemleri`} actions={dayActions(day, props)} />
        </header>
        {day.plans.length === 0 && <div className="vd-empty"><p>Boş gün. Bir ders seçip video ekleyebilirsin.</p></div>}
        <ul className="vd-rows">
          {day.plans.map(item => {
            const resource = byId.get(item.resource_id)
            const names = videoCardNames(resource?.subject_name || '', resource?.name || '')
            const palette = color(resource?.subject_id || item.resource_id)
            const progress = itemProgress(item)
            return <li key={item.id} data-video-id={item.id} className={`vd-row ${progress.done ? 'is-done' : ''} ${item.completion_week ? 'is-locked' : ''}`} style={{ ['--vd-accent' as string]: palette.dot }}>
              <button type="button" className="vd-row-open" disabled={!!item.completion_week || !resource} aria-label={`${resource?.name || names.label} izleme ilerlemesi`} onClick={() => props.onProgress(item, resource)} />
              <div className="vd-row-text"><strong style={{ color: palette.text }}>{names.label}</strong>{names.resource && <span>{names.resource}</span>}</div>
              <div className="vd-row-meta"><b>{item.video_count} video</b><span>{minutes(item.video_count * (resource?.avg_video_duration || 0))}</span><small>{videoWatchLabel(item)}</small></div>
              <div className="vd-row-track"><WatchTrack item={item} name={names.label} onQuickWatch={props.onQuickWatch} disabled={!resource} size="lg" max={8} /></div>
              <div className="vd-row-menu"><VideoActionMenu label={`${resource?.name || names.label} seçenekleri`} actions={itemActions(item, day.plans, props)} /></div>
            </li>
          })}
        </ul>
        <button type="button" className="vd-add" onClick={() => props.onAdd(day.date)}><Plus size={15} /> {LONG_DAYS[day.index]} gününe video ekle</button>
      </section>
      <ResourceList {...props} title="Dersler" />
    </div>
    </>}
  </div>
}
