import { useMemo } from 'react'
import { Plus, PlayCircle } from 'lucide-react'
import VideoActionMenu from '../VideoActionMenu'
import { videoCardNames } from '../../lib/videoPresentation'
import { videoPartLabel, watchedVideos } from '../../lib/videoWatch'
import { SHORT_DAYS, LONG_DAYS, cleanName, dayActions, itemActions, itemProgress, minutes, useResourcesById, useWeek } from './shared'
import type { DesignResource, VideoDesignProps } from './shared'
import { Ring } from './parts'

/** C: courses down the side, days across the top; each cell is what to watch of that course that day. */
export default function MatrixDesign(props: VideoDesignProps) {
  const { days, items, resources, color, resourceRows, selectedResId, onSelectResource } = props
  const byId = useResourcesById(resources)
  const { week, total, remainingMinutes } = useWeek(days, items, byId)
  // Every visible course, plus any course that has a plan this week even if it is hidden from the list.
  const rows = useMemo(() => {
    const listed = resourceRows.map(row => row)
    const known = new Set(listed.map(row => row.resource.id))
    const extra: DesignResource[] = []
    week.forEach(day => day.plans.forEach(item => { const resource = byId.get(item.resource_id); if (resource && !known.has(resource.id)) { known.add(resource.id); extra.push(resource) } }))
    const planned = new Set(week.flatMap(day => day.plans.map(item => item.resource_id)))
    return [...listed.map(row => ({ resource: row.resource, row })), ...extra.map(resource => ({ resource, row: undefined }))]
      .sort((a, b) => Number(planned.has(b.resource.id)) - Number(planned.has(a.resource.id)))
  }, [resourceRows, week, byId])

  return <div className="vd vd-matrix">
    <section className="vd-matrix-top">
      <Ring value={total.count ? total.watched / total.count : 0} size={44} stroke={5}><b>{total.count ? Math.round(total.watched / total.count * 100) : 0}%</b></Ring>
      <div><strong>{total.watched}/{total.count} video izlendi</strong><span>Bu hafta {minutes(total.minutes)} · kalan {minutes(remainingMinutes)}</span></div>
      {props.resume.slice(0, 1).map(({ item, resource }) => <button key={item.id} type="button" className="vd-resume" onClick={() => props.onProgress(item, resource)}><PlayCircle size={16} aria-hidden="true" /><span><small>Kaldığın yerden</small>{cleanName(resource?.name)}</span><b>{videoPartLabel(item)}</b></button>)}
      <span className="vd-matrix-legend"><i className="is-plan" /> planlı <i className="is-part" /> yarım <i className="is-full" /> izlendi</span>
      <button type="button" className="vd-primary" onClick={props.onAddResource}><Plus size={14} /> Ders ekle</button>
    </section>
    <div className="vd-matrix-scroll">
      <table className="vd-table">
        <thead><tr>
          <th scope="col" className="vd-corner">Ders</th>
          {week.map(day => <th key={day.key} scope="col" className={day.isToday ? 'is-today' : ''}>
            <span className="vd-th"><span>{SHORT_DAYS[day.index]} <b>{day.date.getDate()}</b></span>{day.isToday && <em>Bugün</em>}
              <VideoActionMenu label={`${LONG_DAYS[day.index]} işlemleri`} actions={dayActions(day, props, true)} /></span>
          </th>)}
        </tr></thead>
        <tbody>
          {rows.map(({ resource, row }) => {
            const palette = color(resource.subject_id)
            const selected = selectedResId === resource.id
            return <tr key={resource.id} className={selected ? 'is-selected' : ''}>
              <th scope="row" className="vd-course-cell">
                <div className="vd-course-head">
                  <button type="button" aria-pressed={selected} onClick={() => onSelectResource(selected ? null : resource.id)}>
                    <i className="vd-dot" style={{ background: palette.dot }} aria-hidden="true" />
                    <span><strong>{cleanName(resource.name)}</strong>{row && <small>{row.watched}/{row.total} · {row.done ? 'tamamlandı' : `kalan ${minutes(row.remainingMinutes)}`}</small>}</span>
                  </button>
                  {row && <VideoActionMenu label={`${cleanName(resource.name)} işlemleri`} actions={props.resourceActions(resource)} />}
                </div>
                {row && <span className="vd-bar"><i style={{ width: `${row.pct}%`, background: row.done ? '#3c806a' : palette.dot }} /></span>}
                {props.resourceEditor(resource)}
              </th>
              {week.map(day => {
                const plans = day.plans.filter(item => item.resource_id === resource.id)
                return <td key={day.key} className={day.isToday ? 'is-today' : ''}>
                  {plans.map(item => {
                    const progress = itemProgress(item)
                    const names = videoCardNames(resource.subject_name || '', resource.name)
                    const state = item.completion_week || progress.done ? 'is-full' : progress.current > 0 ? 'is-part' : 'is-plan'
                    return <div key={item.id} data-video-id={item.id} className={`vd-cell ${state}`} style={{ ['--vd-accent' as string]: palette.dot, ['--vd-fill' as string]: `${(item.completion_week ? 1 : progress.ratio) * 100}%` }}>
                      <button type="button" className="vd-cell-open" disabled={!!item.completion_week} title={`${cleanName(resource.name)} · ${item.video_count} video · ${minutes(item.video_count * resource.avg_video_duration)}`}
                        aria-label={`${names.label} ${LONG_DAYS[day.index]}: ${watchedVideos(item)}/${item.video_count} video izlendi. İzleme durumunu güncelle`} onClick={() => props.onProgress(item, resource)}>
                        <b>{item.video_count} <span>video</span></b><small>{item.completion_week ? 'Pzt’ye kayıtlı' : progress.done ? 'izlendi' : progress.split ? `${progress.current}/${progress.units} parça` : `${progress.current}/${progress.units} izlendi`}</small>
                      </button>
                      {!item.completion_week && !progress.done && <button type="button" className="vd-cell-plus" aria-label={`${names.label}: bir ${progress.unit} daha izlendi`} onClick={() => props.onQuickWatch(item, progress.current + 1)}>+1</button>}
                      <span className="vd-cell-menu"><VideoActionMenu label={`${names.label} seçenekleri`} actions={itemActions(item, day.plans, props)} /></span>
                    </div>
                  })}
                  {plans.length === 0 && <button type="button" className="vd-cell-add" aria-label={`${cleanName(resource.name)}: ${LONG_DAYS[day.index]} gününe video ekle`} onClick={() => props.onAdd(day.date, resource.id)}><Plus size={14} /></button>}
                </td>
              })}
            </tr>
          })}
          {rows.length === 0 && <tr><td colSpan={8} className="vd-empty">Henüz ders yok. “Ders ekle” ile bir video kaynağı ekle.</td></tr>}
        </tbody>
        <tfoot><tr>
          <th scope="row">Gün toplamı</th>
          {week.map(day => <td key={day.key} className={day.isToday ? 'is-today' : ''}>
            {day.count ? <><b>{day.watched}/{day.count}</b><small>{minutes(day.minutes)}</small><span className="vd-bar"><i style={{ width: `${day.watched / day.count * 100}%` }} /></span></> : <small>—</small>}
          </td>)}
        </tr></tfoot>
      </table>
    </div>
  </div>
}
