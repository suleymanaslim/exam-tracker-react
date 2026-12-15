import type { RefObject } from 'react'
import { CheckCheck, GripVertical, Plus } from 'lucide-react'
import VideoActionMenu from '../VideoActionMenu'
import { useCalendarCardDrag } from '../../lib/useVideoCardDrag'
import { videoCardNames, videoWatchLabel } from '../../lib/videoPresentation'
import { LONG_DAYS, SHORT_DAYS, dayActions, itemActions, itemProgress, minutes } from './shared'
import type { CalendarVideo, DesignResource, VideoDesignProps, WeekDay } from './shared'
import { WatchTrack } from './parts'

/** The whole week in the Focus style: seven columns of cards, moved by dragging the handle like the current calendar. */
export default function WeekBoard({ boardRef, props, week, byId, onOpenDay }: { boardRef?: RefObject<HTMLDivElement | null>; props: VideoDesignProps; week: WeekDay[]; byId: Map<string, DesignResource>; onOpenDay: (index: number) => void }) {
  const drag = useCalendarCardDrag<CalendarVideo>(props.onMove, date => { const index = week.findIndex(day => day.key === date); if (index >= 0) props.onSelectDay(index) },
    { handleSelector: '.vd-wcard-handle', scrollSelector: '.vd-week-scroll' })

  return <div ref={boardRef} className={`vd-week ${drag.preview ? 'is-dragging' : ''}`} onClickCapture={event => { if (drag.consumeClick()) { event.preventDefault(); event.stopPropagation() } }}>
    <div className="vd-week-scroll"><div className="vd-week-board">
      {week.map(day => {
        const pending = day.plans.some(item => !item.completion_week && !itemProgress(item).done)
        return <section key={day.key} data-date={day.key} data-video-drop-date={day.key} aria-label={`${LONG_DAYS[day.index]} video planı`}
          className={`vd-wcol ${day.isToday ? 'is-today' : ''} ${day.count && day.watched >= day.count ? 'is-done' : ''} ${drag.preview?.target === day.key ? 'is-target' : ''}`}>
          <header className="vd-wcol-head">
            <button type="button" className="vd-wcol-title" data-print-keep onClick={() => onOpenDay(day.index)} title="Günü aç">
              <span>{SHORT_DAYS[day.index]}</span><strong>{day.date.getDate()}</strong>{day.isToday && <em>Bugün</em>}
            </button>
            <div className="vd-wcol-tools" data-print-remove>
              {pending && <button type="button" className="vd-icon" aria-label={`${LONG_DAYS[day.index]} tümünü izlendi say`} title="Tümünü izlendi say" onClick={() => props.onCompleteDay(day.plans)}><CheckCheck size={15} /></button>}
              <VideoActionMenu label={`${LONG_DAYS[day.index]} işlemleri`} actions={dayActions(day, props)} />
            </div>
            <p>{day.count ? `${day.count} video · ${minutes(day.minutes)}` : 'Plan yok'}</p>
            {day.count > 0 && <div className="vd-wcol-progress"><span className="vd-bar"><i style={{ width: `${day.watched / day.count * 100}%` }} /></span><small>{day.watched}/{day.count}</small></div>}
          </header>
          <ul className="vd-wcards">
            {day.plans.map(item => {
              const resource = byId.get(item.resource_id)
              const names = videoCardNames(resource?.subject_name || '', resource?.name || '')
              const palette = props.color(resource?.subject_id || item.resource_id)
              const progress = itemProgress(item)
              return <li key={item.id} data-video-id={item.id} style={{ ['--vd-accent' as string]: palette.dot }}
                className={`vd-wcard ${progress.done ? 'is-done' : ''} ${item.completion_week ? 'is-locked' : ''} ${drag.preview?.item.id === item.id ? 'is-drag-source' : ''}`}>
                <button type="button" className="vd-wcard-open" disabled={drag.moving || !!item.completion_week || !resource} aria-label={item.completion_week ? 'Pazartesiye kaydedilen 1 video' : `${resource?.name || names.label} izleme ilerlemesi`} title={item.completion_week ? 'Kaydedildi. Geri almak için ⋯ menüsünü kullan.' : 'İzleme durumunu güncelle'} onClick={() => props.onProgress(item, resource)} />
                <div className="vd-wcard-tools" data-print-remove>
                  {!item.completion_week && <button type="button" className="vd-wcard-handle" aria-label={`${names.label} başka güne taşı`} title="Basılı tutup sürükle · klavyede sol/sağ ok" disabled={drag.moving}
                    onPointerDown={event => drag.start(event, item)} onPointerMove={drag.move} onPointerUp={drag.end} onPointerCancel={drag.cancel} onLostPointerCapture={drag.cancel}
                    onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); const target = week[day.index + (event.key === 'ArrowLeft' ? -1 : 1)]; if (target) void drag.saveMove(item, target.key, true) } }}><GripVertical size={15} /></button>}
                  <VideoActionMenu label={`${resource?.name || names.label} seçenekleri`} actions={itemActions(item, day.plans, props)} />
                </div>
                <strong style={{ color: palette.text }}>{names.label}</strong>
                {names.resource && <span className="vd-wcard-source">{names.resource}</span>}
                <span className="vd-wcard-meta"><b>{item.video_count} video</b> · {minutes(item.video_count * (resource?.avg_video_duration || 0))}</span>
                <span className="vd-wcard-status">{videoWatchLabel(item)}</span>
                <span className="vd-wcard-track"><WatchTrack item={item} name={names.label} onQuickWatch={props.onQuickWatch} disabled={drag.moving || !resource} max={5} /></span>
              </li>
            })}
          </ul>
          <button type="button" className="vd-wcol-add" data-print-remove onClick={() => props.onAdd(day.date)} aria-label={`${LONG_DAYS[day.index]} video ekle`}><Plus size={14} /> Video ekle</button>
        </section>
      })}
    </div></div>
    {drag.preview && <div className="vd-drag-preview" data-print-remove aria-hidden="true" style={{ left: drag.preview.x + 12, top: drag.preview.y + 12 }}>{videoCardNames(byId.get(drag.preview.item.resource_id)?.subject_name || '', '').label}<span>{drag.preview.item.video_count} video</span></div>}
    <span className="vd-sr" data-print-remove role="status" aria-live="polite">{drag.moving ? 'Video taşınıyor…' : ''}</span>
  </div>
}
