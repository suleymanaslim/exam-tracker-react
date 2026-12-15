import { Plus } from 'lucide-react'
import VideoActionMenu from '../VideoActionMenu'
import { cleanName, minutes } from './shared'
import type { VideoDesignProps } from './shared'
import { Ring } from './parts'

/** Course progress used by the Focus layout: ring, name and what is left. */
export default function ResourceList(props: VideoDesignProps & { title: string; layout?: 'list' | 'grid' }) {
  const { resourceRows, color, selectedResId, onSelectResource } = props
  return <aside className={`vd-courses ${props.layout === 'grid' ? 'is-grid' : ''}`} aria-label={props.title}>
    <header><h2>{props.title} <small>{resourceRows.length}</small></h2><button type="button" className="vd-primary" onClick={props.onAddResource}><Plus size={14} /> Ekle</button></header>
    {selectedResId && <p className="vd-hint">Seçili ders, “video ekle” ile doğrudan eklenir. Kaldırmak için tekrar dokun.</p>}
    <ul>
      {resourceRows.map(row => {
        const palette = color(row.resource.subject_id)
        const selected = selectedResId === row.resource.id
        return <li key={row.resource.id} className={selected ? 'is-selected' : ''}>
          <button type="button" className="vd-course" aria-pressed={selected} onClick={() => onSelectResource(selected ? null : row.resource.id)}>
            <Ring value={row.pct / 100} size={34} stroke={4} color={row.done ? '#3c806a' : palette.dot}><small>{row.pct}</small></Ring>
            <span><strong>{cleanName(row.resource.name)}</strong><small>{row.watched}/{row.total} video · {row.done ? 'tamamlandı' : `kalan ${minutes(row.remainingMinutes)}`}</small></span>
          </button>
          <VideoActionMenu label={`${cleanName(row.resource.name)} işlemleri`} actions={props.resourceActions(row.resource)} />
          {props.resourceEditor(row.resource)}
        </li>
      })}
      {resourceRows.length === 0 && <li className="vd-empty"><p>Henüz ders yok. “Ekle” ile bir video kaynağı ekle.</p></li>}
    </ul>
  </aside>
}
