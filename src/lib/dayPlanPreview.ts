// Çalışma sayfasındaki "Bugünün planı" için ileri günlerin salt okunur önizlemesi.
import { localDayKey } from './statsPeriod.ts'

export const MAX_DAY_OFFSET = 6

export interface PreviewRow { id: string; name: string; detail: string; kind: 'video' | 'study' | 'questions'; tag?: string | null }
export interface DayPlanPreview { videos: PreviewRow[]; weekly: PreviewRow[]; questions: PreviewRow[]; plannedMinutes: number }

export function shiftDayKey(dayKey: string, offset: number) {
  const date = new Date(`${dayKey}T12:00:00`)
  date.setDate(date.getDate() + offset)
  return localDayKey(date)
}

/** Kenar çubuğu başlığı: Bugünün planı · Yarının planı · 9 Aralık Çarşamba planı */
export function dayPlanTitle(offset: number, dayKey: string) {
  if (offset <= 0) return 'Bugünün planı'
  if (offset === 1) return 'Yarının planı'
  const label = new Date(`${dayKey}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })
  return `${label} planı`
}

const cleanResource = (name: string) => name.replace(/MEB-AGS|MEB AGS/g, '').replace(/\s+/g, ' ').trim()
const fold = (value: string) => value.toLocaleLowerCase('tr-TR')

/**
 * Video görevinde ders adının altında gösterilecek kısa kaynak etiketi.
 * Ders adını tekrar eden kısım atılır; geriye "Video Ders Notları" gibi genel bir ad kalırsa etiket gösterilmez.
 * "Eğitim Bilimleri ve Türk Milli Eğitim Sistemi Video Ders Notları" → null, "Mevlüt Gündüz Soru" → "Mevlüt Gündüz Soru".
 */
export function resourceTag(resourceName: string | null | undefined, subjectName: string | null | undefined): string | null {
  if (!resourceName) return null
  let label = cleanResource(resourceName)
  const subject = cleanResource(subjectName || '')
  if (subject) {
    // Remove the subject only as whole words: "Coğrafyanın Kodları" keeps its name.
    const folded = fold(label), key = fold(subject)
    const isLetter = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch)
    let at = folded.indexOf(key)
    while (at >= 0 && (isLetter(folded[at - 1]) || isLetter(folded[at + key.length]))) at = folded.indexOf(key, at + 1)
    if (at >= 0) label = `${label.slice(0, at)} ${label.slice(at + subject.length)}`
  }
  label = label.replace(/\s+/g, ' ').replace(/^[\s·\-–—:|]+|[\s·\-–—:|]+$/g, '').trim()
  if (!label || /^(video|videolar[ıi]?)?\s*(ders)?\s*(not(lar[ıi])?)?$/i.test(label)) return null
  return label
}
export const minutesText = (minutes: number) => {
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60)
  return h && m ? `${h} sa ${m} dk` : h ? `${h} sa` : `${m} dk`
}

export interface VideoRow { id: string; video_count: number | null; resources: { name: string | null; avg_video_duration: number | null; subjects: { name: string | null } | null } | null }
export interface StudyRow { id: string; subject_id: string | null; title: string | null; planned_minutes: number | null }
export interface QuestionRow { id: string; period: 'day' | 'week'; note: string | null; target_questions: number | null; subjects: { name: string | null } | null; resources: { name: string | null } | null }

export function buildDayPlanPreview(videos: VideoRow[], studies: StudyRow[], questions: QuestionRow[], subjectNames: Map<string, string>): DayPlanPreview {
  let plannedMinutes = 0
  const videoRows = videos.map(v => {
    const count = v.video_count || 1
    const minutes = count * (v.resources?.avg_video_duration || 0)
    plannedMinutes += minutes
    return {
      id: `vpi_${v.id}`, kind: 'video' as const,
      name: v.resources?.subjects?.name || 'Video',
      tag: resourceTag(v.resources?.name, v.resources?.subjects?.name),
      detail: `${count} video${minutes ? ` · ≈${minutesText(minutes)}` : ''}`,
    }
  })
  const weeklyRows = studies.map(item => {
    const minutes = item.planned_minutes || 0
    plannedMinutes += minutes
    return {
      id: item.id, kind: 'study' as const,
      name: subjectNames.get(item.subject_id || '') || item.title || 'Çalışma',
      detail: [item.title && subjectNames.has(item.subject_id || '') ? item.title : null, minutes ? `${minutesText(minutes)} plan` : 'Günlük plan'].filter(Boolean).join(' · '),
    }
  })
  const questionRows = questions.map(q => ({
    id: q.id, kind: 'questions' as const,
    name: q.subjects?.name || 'Ders kaldırıldı',
    detail: [q.note, q.resources?.name, `${q.target_questions} soru`, q.period === 'week' ? 'Haftalık' : null].filter(Boolean).join(' · '),
  }))
  return { videos: videoRows, weekly: weeklyRows, questions: questionRows, plannedMinutes }
}
