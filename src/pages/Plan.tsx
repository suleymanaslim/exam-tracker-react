import './Plan.css'
import PageHeader from '../components/PageHeader'
import { localDayKey } from '../lib/statsPeriod'
import { findWeeklyPlans } from '../lib/weeklyPlanDates'
import { useEffect, useState, useMemo, type CSSProperties } from 'react'
import { PALETTE } from '../components/dashboard/model'
import { videoCardNames } from '../lib/videoPresentation'
import { supabase, getCurrentUser } from '../lib/supabase'
import {
  Calendar, Plus, Trash2, Copy, ChevronLeft, ChevronRight, Clock,
  Shield, Globe, BookOpen, Calculator, Target, Database, PlayCircle, MoreHorizontal
} from 'lucide-react'
import Swal from 'sweetalert2'
import type { LucideIcon } from 'lucide-react'
import { useAdminStore } from '../lib/adminStore'
import { useSettingsStore } from '../lib/settingsStore'

/* ── Tipler ── */
interface Exam { id: string; name: string; color: string }
interface Subject { id: string; exam_id: string; name: string }
interface Resource { id: string; subject_id: string; name: string; resource_type: string }
interface PlanItem {
  id: string; weekly_plan_id: string; day_of_week: number
  subject_id: string | null; resource_id: string | null
  title: string | null; planned_minutes: number; sort_order: number
}

const dayNames = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']
const dayShort = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']

const examIcons: Record<string, LucideIcon> = {
  AGS: Shield, 'YDS/YÖKDİL': Globe, IELTS: BookOpen, ALES: Calculator,
}

/* ── Hafta hesaplama ── */
function getMonday(d: Date) {
  const date = new Date(d)
  const day = date.getDay()
  const diff = date.getDate() - day + (day === 0 ? -6 : 1)
  date.setDate(diff)
  date.setHours(0, 0, 0, 0)
  return date
}

function formatDate(d: Date) {
  return localDayKey(d)
}

function formatDateTR(d: Date) {
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
}

function planDuration(minutes: number) {
  const value=Math.max(0,Math.round(minutes))
  return value>=60?`${Math.floor(value/60)} sa${value%60?` ${value%60} dk`:''}`:`${value} dk`
}

export default function Plan() {
  const { impersonatedUserId } = useAdminStore()
  const [userId, setUserId] = useState<string | null>(null)
  const [weekStart, setWeekStart] = useState(() => getMonday(new Date()))
  const [exams, setExams] = useState<Exam[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [resources, setResources] = useState<Resource[]>([])
  const [loadedPlanIds, setLoadedPlanIds] = useState<string[]>([])
  const [planId, setPlanId] = useState<string | null>(null)
  const [items, setItems] = useState<PlanItem[]>([])
  const [videoItems, setVideoItems] = useState<any[]>([])
  const { offDay } = useSettingsStore()
  const [selectedDay, setSelectedDay] = useState(() => {
    const today = new Date().getDay()
    return today === 0 ? 7 : today // 1=Pzt ... 7=Paz
  })

  // Form state
  const [selExam, setSelExam] = useState('')
  const [selSubject, setSelSubject] = useState('')
  const [selResource, setSelResource] = useState('')
  const [selHours, setSelHours] = useState(0)
  const [selMinutes, setSelMinutes] = useState(30)
  const [selTitle, setSelTitle] = useState('')
  const [saving, setSaving] = useState(false)

  const weekEnd = useMemo(() => {
    const d = new Date(weekStart)
    d.setDate(d.getDate() + 6)
    return d
  }, [weekStart])

  // Load user & data
  useEffect(() => {
    getCurrentUser().then(({ data: { user } }) => {
      if (user) {
        const targetUid = impersonatedUserId || user.id
        setUserId(targetUid)
        loadData(targetUid)
      }
    })
  }, [impersonatedUserId])

  const loadData = async (uid: string) => {
    supabase.from('exams').select('*').eq('user_id', uid).then(r => r.data && setExams(r.data))
    supabase.from('subjects').select('*').eq('user_id', uid).then(r => r.data && setSubjects(r.data))
    supabase.from('resources').select('*').eq('user_id', uid).then(r => r.data && setResources(r.data))
  }

  // Load/create weekly plan
  useEffect(() => {
    if (!userId) return
    const ws = formatDate(weekStart)
    
    // Calculate week dates
    const weekDates = Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(weekStart)
      d.setDate(d.getDate() + i)
      return formatDate(d)
    })

    let active = true
    const loadPlan = async () => {
      const videos = supabase.from('video_plan_items').select('*').eq('user_id', userId).in('date', weekDates)
      const [planResult, videoResult] = await Promise.all([findWeeklyPlans(supabase, userId, weekStart), videos])
      if (!active) return
      setVideoItems(videoResult.data ?? [])
      // 1. Haftalık plan ve normal plan maddeleri
      const { data: plans, error } = planResult
      if (error) { void Swal.fire('Plan yüklenemedi', 'Lütfen tekrar deneyin.', 'error'); return }
      if (plans?.length) {
        const ids = plans.map(plan => plan.id)
        setPlanId(ids[0]); setLoadedPlanIds(ids)
        const { data: pi } = await supabase.from('plan_items').select('*').in('weekly_plan_id', ids).order('sort_order')
        if (active) setItems(pi ?? [])
      } else {
        const { data: np } = await supabase.from('weekly_plans').insert({ user_id: userId, week_start_date: ws }).select().single()
        if (np) { setPlanId(np.id); setLoadedPlanIds([np.id]); setItems([]) }
      }

    }
    void loadPlan()
    return () => { active = false }
  }, [userId, weekStart])

  // Filtered selects
  const filteredSubjects = subjects.filter(s => s.exam_id === selExam)
  const filteredResources = resources.filter(r => r.subject_id === selSubject)

  const selectedDateStr = useMemo(() => {
    const d = new Date(weekStart)
    d.setDate(d.getDate() + (selectedDay - 1))
    return formatDate(d)
  }, [weekStart, selectedDay])

  const dayVideoItems = videoItems.filter(v => v.date === selectedDateStr).map(v => {
    const res = resources.find((r: any) => r.id === v.resource_id) as any
    const sub = subjects.find((s: any) => s.id === res?.subject_id) as any
    
    let cleanName = (res?.name || sub?.name || 'Video').replace(/MEB-AGS|MEB AGS/g, '').trim()
    
    return {
      id: 'vpi_' + v.id,
      weekly_plan_id: 'video',
      day_of_week: selectedDay,
      subject_id: res?.subject_id || null,
      resource_id: v.resource_id,
      title: v.completion_week ? `${cleanName} · 1 video izlendi` : `${cleanName} ${v.video_count}`,
      videoCount: v.completion_week ? 1 : v.video_count,
      watchedNote: v.completion_week ? 'izlendi' : '',
      planned_minutes: v.completion_week ? 0 : v.video_count * (res?.avg_video_duration || 0),
      sort_order: -1,
      isVideo: true,
      originalId: v.id
    }
  })

  const regularDayItems = items.filter(i => i.day_of_week === selectedDay)
  const dayItems = [...dayVideoItems, ...regularDayItems]
  const dayTotalMin = dayItems.reduce((s, i) => s + i.planned_minutes, 0)

  // Subject -> Exam lookup
  const subjectToExam = useMemo(() => {
    const map: Record<string, string> = {}
    subjects.forEach(s => { map[s.id] = s.exam_id })
    return map
  }, [subjects])

  const getExamForSubject = (subjectId: string | null) => {
    if (!subjectId) return null
    const examId = subjectToExam[subjectId]
    return exams.find(e => e.id === examId) ?? null
  }

  const getSubjectName = (id: string | null) => subjects.find(s => s.id === id)?.name ?? ''
  const getResourceName = (id: string | null) => resources.find(r => r.id === id)?.name ?? ''
  // One colour per subject, shared by the day's band and its rows.
  const subjectColor = (id: string | null) => { const index = subjects.findIndex(s => s.id === id); return index >= 0 ? PALETTE[index % PALETTE.length] : '' }
  // Short names, as in the video plan: the subject as title, amount and source underneath.
  const rowNames = (item: any) => {
    const subject = getSubjectName(item.subject_id), resource = getResourceName(item.resource_id)
    if (item.isVideo) {
      const { label, resource: source } = videoCardNames(subject || resource, resource)
      return { title: label, detail: [`${item.videoCount} video${item.watchedNote ? ` · ${item.watchedNote}` : ''}`, source].filter(Boolean).join(' · ') }
    }
    const title = (item.title && item.title !== subject ? item.title : '') || subject || 'Çalışma'
    const detail = [title !== subject ? subject : '', resource && resource !== subject && resource !== title ? resource : ''].filter(Boolean).join(' · ')
    return { title, detail }
  }

  // Add item
  const handleAdd = async () => {
    if (!planId || !userId || selectedDay === offDay) return
    setSaving(true)
    const { data } = await supabase.from('plan_items').insert({
      user_id: userId,
      weekly_plan_id: planId,
      day_of_week: selectedDay,
      subject_id: selSubject || null,
      resource_id: selResource || null,
      title: selTitle || null,
      planned_minutes: (selHours * 60) + selMinutes,
      sort_order: dayItems.length,
    }).select().single()
    if (data) setItems(prev => [...prev, data])
    setSelResource(''); setSelTitle('')
    setSaving(false)
  }

  // Delete item
  const handleDelete = async (id: string, isVideo?: boolean) => {
    const video = videoItems.find(item => item.id === id.replace('vpi_', ''))
    const res = await Swal.fire({
      title: 'Planı Sil',
      text: video?.completion_week ? 'İzlediğiniz video kaydedildi. Silerseniz bu kayıt ve izlenen 1 video toplamdan çıkarılacak.' : 'Bu plan maddesini silmek istediğinize emin misiniz?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#94a3b8',
      confirmButtonText: 'Evet, Sil',
      cancelButtonText: 'İptal'
    })
    if (!res.isConfirmed) return
    
    if (isVideo || id.startsWith('vpi_')) {
      const originalId = id.replace('vpi_', '')
      const { error } = await supabase.from('video_plan_items').delete().eq('id', originalId)
      if (error) { void Swal.fire('Silinemedi', 'Video kaydı silinemedi. Tekrar deneyin.', 'error'); return }
      setVideoItems(prev => prev.filter(i => i.id !== originalId))
    } else {
      await supabase.from('plan_items').delete().eq('id', id)
      setItems(prev => prev.filter(i => i.id !== id))
    }
  }

  // Copy last week
  const handleCopyLastWeek = async () => {
    if (!userId || !planId) return
    const lastMonday = new Date(weekStart)
    lastMonday.setDate(lastMonday.getDate() - 7)
    const { data: lastPlans } = await findWeeklyPlans(supabase, userId, lastMonday)
    if (!lastPlans?.length) { void Swal.fire({ icon: 'info', title: 'Geçen hafta plan bulunamadı' }); return }
    const { data: lastItems } = await supabase.from('plan_items').select('*').in('weekly_plan_id', lastPlans!.map(plan => plan.id))
    if (!lastItems || lastItems.length === 0) { void Swal.fire({ icon: 'info', title: 'Geçen haftanın planı boş' }); return }
    const confirm = await Swal.fire({ title: 'Geçen haftayı kopyala?', text: `${lastItems.length} çalışma bu haftaya eklenecek. Mevcut maddeler korunur.`, icon: 'question', showCancelButton: true, confirmButtonText: 'Kopyala', cancelButtonText: 'Vazgeç', confirmButtonColor: '#4269a8' })
    if (!confirm.isConfirmed) return
    const newItems = lastItems.map(i => ({
      user_id: userId,
      weekly_plan_id: planId,
      day_of_week: i.day_of_week,
      subject_id: i.subject_id,
      resource_id: i.resource_id,
      title: i.title,
      planned_minutes: i.planned_minutes,
      sort_order: i.sort_order,
    }))
    const { data: inserted } = await supabase.from('plan_items').insert(newItems).select()
    if (inserted) { setItems(prev => [...prev, ...inserted]); void Swal.fire({ icon: 'success', title: `${inserted.length} çalışma kopyalandı`, toast: true, position: 'top-end', timer: 2000, showConfirmButton: false }) }
  }

  // Load Example Plan (JSON)
  const loadExamplePlan = async () => {
    if (!userId || !planId) return
    const res = await Swal.fire({
      title: 'Örnek Planı Yükle',
      text: 'Bu haftanın mevcut planını silip örnek planı yüklemek istediğine emin misin?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#2563eb',
      cancelButtonColor: '#94a3b8',
      confirmButtonText: 'Evet, Yükle',
      cancelButtonText: 'İptal'
    })
    if (!res.isConfirmed) return
    
    // Clear current items
    await supabase.from('plan_items').delete().in('weekly_plan_id', loadedPlanIds.length ? loadedPlanIds : [planId])
    setItems([])

    const subjectMap: Record<string, string> = {}
    subjects.forEach(s => subjectMap[s.name] = s.id)
    const resourceMap: Record<string, string> = {}
    resources.forEach(r => resourceMap[r.name] = r.id)

    const planData = [
      { day: 1, subject: 'Eğitim Bilimleri ve Türk Milli Eğitim Sistemi', resource: 'MEB-AGS Eğitim Bilimleri ve Türk Milli Eğitim Sistemi Video Ders Notları', title: 'Video ders', minutes: 90 },
      { day: 1, subject: 'Mevzuat Bilgisi', resource: 'MEB-AGS Mevzuat Bilgisi Video Ders Notları', title: 'Video ders', minutes: 90 },
      { day: 1, subject: 'Kelime Çalışması', resource: '60 Günde YDS Kelimeleri', title: 'Günlük 30-40 kelime', minutes: 60 },
      { day: 1, subject: 'Kelime Çalışması', resource: 'Vocabulary Kaynağı', title: 'Vocabulary pratiği', minutes: 30 },
      { day: 2, subject: 'YDS/YÖKDİL Genel', resource: 'Makalelerle YDS', title: 'Okuma + çeviri', minutes: 90 },
      { day: 2, subject: 'YDS/YÖKDİL Genel', resource: 'Geçmiş YDS Sınavları', title: 'Soru çözümü', minutes: 60 },
      { day: 2, subject: 'Listening', resource: 'IELTS Liz', title: 'Focused listening pratiği', minutes: 60 },
      { day: 2, subject: 'Reading', resource: 'IELTS Official Cambridge Guide', title: 'Reading pratiği', minutes: 60 },
      { day: 3, subject: 'Tarih', resource: 'MEB AGS Tarih Video Ders Notları', title: 'Video ders', minutes: 90 },
      { day: 3, subject: 'Türkiye Coğrafyası', resource: 'MEB AGS Türkiye Coğrafyası Video Ders Notları', title: 'Video ders', minutes: 90 },
      { day: 3, subject: 'Kelime Çalışması', resource: '60 Günde YDS Kelimeleri', title: 'Önceki günün kelime tekrarı', minutes: 60 },
      { day: 3, subject: 'Kelime Çalışması', resource: 'Vocabulary Kaynağı', title: 'Vocabulary pratiği', minutes: 30 },
      { day: 4, subject: 'Temel Matematik', resource: 'Yediiklim Temel Matematik', title: 'Konu çalışması', minutes: 120 },
      { day: 4, subject: 'Sayısal Yetenek', resource: 'MEB AGS Sayısal Yetenek Video Ders Notları', title: 'Video ders', minutes: 90 },
      { day: 4, subject: null, resource: null, title: 'Karma soru çözümü (Matematik + Sayısal Yetenek)', minutes: 60 },
      { day: 5, subject: 'YDS/YÖKDİL Genel', resource: 'Geçmiş YDS Sınavları', title: 'Haftalık deneme sınavı + değerlendirme', minutes: 120 },
      { day: 5, subject: 'Speaking', resource: 'IELTS Liz', title: 'Speaking pratiği', minutes: 60 },
      { day: 5, subject: 'Writing', resource: 'IELTS Official Cambridge Guide', title: 'Writing pratiği', minutes: 90 },
      { day: 6, subject: 'Paragraf / Sözel', resource: 'Pegem Paragraf', title: 'Paragraf çalışması', minutes: 90 },
      { day: 6, subject: 'Sözel Yetenek', resource: 'MEB AGS Sözel Yetenek Video Ders Notları', title: 'Video ders', minutes: 90 },
      { day: 6, subject: null, resource: null, title: 'Haftalık genel tekrar + karışık soru bankası', minutes: 90 },
    ]

    const newItems = planData.map((item, i) => ({
      user_id: userId,
      weekly_plan_id: planId,
      day_of_week: item.day,
      subject_id: item.subject ? (subjectMap[item.subject] ?? null) : null,
      resource_id: item.resource ? (resourceMap[item.resource] ?? null) : null,
      title: item.title,
      planned_minutes: item.minutes,
      sort_order: i,
    }))

    const { data: inserted } = await supabase.from('plan_items').insert(newItems).select()
    if (inserted) setItems(inserted)
  }


  // Navigate weeks
  const prevWeek = () => { const d = new Date(weekStart); d.setDate(d.getDate() - 7); setWeekStart(d) }
  const nextWeek = () => { const d = new Date(weekStart); d.setDate(d.getDate() + 7); setWeekStart(d) }
  const thisMonday = getMonday(new Date())
  const isCurrentWeek = formatDate(thisMonday) === formatDate(weekStart)
  const todayNum = (() => { const t = new Date().getDay(); return t === 0 ? 7 : t })()
  const goThisWeek = () => { setWeekStart(thisMonday); setSelectedDay(todayNum === offDay ? (todayNum % 7) + 1 : todayNum) }

  const videoMinutes = (v: any) => v.completion_week ? 0 : v.video_count * ((resources.find(r => r.id === v.resource_id) as any)?.avg_video_duration || 0)
  const daySummaries = dayShort.map((short, i) => {
    const dayNum = i + 1
    const date = new Date(weekStart); date.setDate(date.getDate() + i)
    const dateStr = formatDate(date)
    const regular = items.filter(p => p.day_of_week === dayNum)
    const videos = videoItems.filter(p => p.date === dateStr)
    const minutes = regular.reduce((sum, p) => sum + p.planned_minutes, 0) + videos.reduce((sum, v) => sum + videoMinutes(v), 0)
    return { dayNum, short, date, minutes, count: regular.length + videos.length, off: dayNum === offDay, today: isCurrentWeek && dayNum === todayNum }
  })
  const weekMinutes = daySummaries.reduce((sum, d) => sum + d.minutes, 0)
  const weekCount = daySummaries.reduce((sum, d) => sum + d.count, 0)
  const activeDays = daySummaries.filter(d => d.count > 0).length
  const maxDayMinutes = Math.max(60, ...daySummaries.map(d => d.minutes))
  const totalFormMinutes = selHours * 60 + selMinutes
  const setFormMinutes = (minutes: number) => { setSelHours(Math.floor(minutes / 60)); setSelMinutes(minutes % 60) }
  const selectedExam = exams.find(e => e.id === selExam)

  const formFields = <form className="plan-form" onSubmit={e => { e.preventDefault(); void handleAdd() }}>
    <fieldset className="plan-field"><legend>Sınav</legend>
      {exams.length === 0 ? <p className="plan-hint">Önce Konular sayfasından sınav ekleyin.</p> :
      <div className="plan-chips" role="group" aria-label="Sınav seç">{exams.map(ex => <button type="button" key={ex.id} aria-pressed={selExam === ex.id} className={`plan-chip ${selExam === ex.id ? 'is-selected' : ''}`} style={{ '--chip-color': ex.color || '#4269a8' } as CSSProperties} onClick={() => { setSelExam(ex.id); setSelSubject(''); setSelResource('') }}><span className="plan-chip-dot" aria-hidden="true" />{ex.name}</button>)}</div>}
    </fieldset>
    <fieldset className="plan-field" disabled={!selExam}><legend>Ders</legend>
      {!selExam ? <p className="plan-hint">Dersleri görmek için sınav seçin.</p> : filteredSubjects.length === 0 ? <p className="plan-hint">Bu sınavda ders yok.</p> :
      <div className="plan-chips plan-chips-scroll" role="group" aria-label="Ders seç">{filteredSubjects.map(s => <button type="button" key={s.id} aria-pressed={selSubject === s.id} className={`plan-chip ${selSubject === s.id ? 'is-selected' : ''}`} style={{ '--chip-color': selectedExam?.color || '#4269a8' } as CSSProperties} onClick={() => { setSelSubject(s.id); setSelResource('') }}>{s.name}</button>)}</div>}
    </fieldset>
    {selSubject && filteredResources.length > 0 && <label>Kaynak <span>isteğe bağlı</span><select value={selResource} onChange={e => setSelResource(e.target.value)}><option value="">Kaynak seçme</option>{filteredResources.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
    <label>Not / Başlık <span>isteğe bağlı</span><input value={selTitle} onChange={e => setSelTitle(e.target.value)} placeholder="Örn. konu tekrarı veya 30 kelime" /></label>
    <fieldset className="plan-field"><legend>Çalışma süresi <span className="plan-legend-value">{planDuration(totalFormMinutes)}</span></legend>
      <div className="plan-chips" role="group" aria-label="Hazır süreler">{[15, 30, 45, 60, 90, 120].map(m => <button type="button" key={m} aria-pressed={totalFormMinutes === m} className={`plan-chip plan-chip-time ${totalFormMinutes === m ? 'is-selected' : ''}`} onClick={() => setFormMinutes(m)}>{planDuration(m)}</button>)}</div>
      <div className="plan-duration"><label><input aria-label="Saat" type="number" min={0} max={12} value={selHours} onChange={e => setSelHours(Math.max(0, Number(e.target.value) || 0))} /><span>saat</span></label><label><input aria-label="Dakika" type="number" min={0} max={59} step={5} value={selMinutes} onChange={e => setSelMinutes(Math.max(0, Number(e.target.value) || 0))} /><span>dakika</span></label></div>
    </fieldset>
    <button className="plan-submit" disabled={!selSubject || saving || totalFormMinutes <= 0}><Plus size={16} />{saving ? 'Ekleniyor…' : `${dayNames[selectedDay - 1]} gününe ekle`}</button>
  </form>

  return (
    <div className="weekly-plan">
      <PageHeader icon={Calendar} title="Haftalık Plan" meta="Çalışmalarını gün gün planla, hedeflerine yer aç.">
        <div className="plan-actions">
          <button type="button" onClick={() => void handleCopyLastWeek()}><Copy size={16} />Geçen haftayı kopyala</button>
          <details className="plan-more">
            <summary aria-label="Diğer işlemler" title="Diğer işlemler"><MoreHorizontal size={18} /></summary>
            <div className="plan-more-menu"><button type="button" onClick={e => { (e.currentTarget.closest('details') as HTMLDetailsElement).open = false; void loadExamplePlan() }}><Database size={16} />Örnek planı yükle</button></div>
          </details>
        </div>
      </PageHeader>

      <section className="plan-toolbar" aria-label="Hafta seçimi">
        <div className="plan-week-picker">
          <button type="button" onClick={prevWeek} aria-label="Önceki hafta"><ChevronLeft size={18} /></button>
          <div><span>{isCurrentWeek ? 'BU HAFTA' : 'SEÇİLİ HAFTA'}</span><strong>{formatDateTR(weekStart)} — {formatDateTR(weekEnd)}</strong></div>
          <button type="button" onClick={nextWeek} aria-label="Sonraki hafta"><ChevronRight size={18} /></button>
          {!isCurrentWeek && <button type="button" className="plan-today-button" onClick={goThisWeek}>Bu hafta</button>}
        </div>
        <dl className="plan-week-stats">
          <div><dt>Toplam süre</dt><dd>{planDuration(weekMinutes)}</dd></div>
          <div><dt>Çalışma</dt><dd>{weekCount}</dd></div>
          <div><dt>Aktif gün</dt><dd>{activeDays}/7</dd></div>
        </dl>
      </section>

      <div className="plan-days" role="tablist" aria-label="Haftanın günleri">{daySummaries.map(d =>
        <button key={d.short} type="button" role="tab" id={`plan-tab-${d.dayNum}`} aria-selected={selectedDay === d.dayNum} aria-controls="plan-day-content" disabled={d.off} onClick={() => setSelectedDay(d.dayNum)} className={`${selectedDay === d.dayNum ? 'is-active' : ''} ${d.off ? 'is-off' : ''} ${d.today ? 'is-today' : ''}`}>
          <span className="plan-day-name">{d.today ? 'Bugün' : d.short}</span>
          <strong>{d.date.getDate()}</strong>
          <span>{d.off ? 'Dinlenme' : d.count ? `${d.count} çalışma` : 'Plan yok'}</span>
          <small>{d.off ? '—' : planDuration(d.minutes)}</small>
          {!d.off && <span className="plan-day-meter" aria-hidden="true"><i style={{ width: `${Math.min(100, d.minutes / maxDayMinutes * 100)}%` }} /></span>}
        </button>)}
      </div>

      <div className="plan-grid">
        <section className="plan-card plan-day-content" id="plan-day-content" role="tabpanel" aria-labelledby={`plan-tab-${selectedDay}`}>
          <div className="plan-card-head"><div><p className="plan-eyebrow">GÜNLÜK PROGRAM</p><h2>{dayNames[selectedDay - 1]} <small className="plan-head-date">{formatDateTR(daySummaries[selectedDay - 1].date)}</small></h2></div><span className="plan-total"><Clock size={15} />{planDuration(dayTotalMin)}</span></div>
          {selectedDay !== offDay && dayTotalMin > 0 && <div className="plan-timeline" aria-label={`Günün dağılımı: ${dayItems.filter(item => item.planned_minutes > 0).map(item => `${rowNames(item).title} ${planDuration(item.planned_minutes)}`).join(', ')}`} role="img">
            {dayItems.filter(item => item.planned_minutes > 0).map(item => <span key={item.id} style={{ flexGrow: item.planned_minutes, background: subjectColor(item.subject_id) || '#7188a7' }} title={`${rowNames(item).title} · ${planDuration(item.planned_minutes)}`}>{rowNames(item).title}</span>)}
          </div>}
          <div className="plan-list">{selectedDay === offDay ? <div className="plan-empty"><Calendar size={28} /><h3>Dinlenme günü</h3><p>Bugün kendine zaman ayır.</p></div> : dayItems.length === 0 ? <div className="plan-empty"><Calendar size={28} /><h3>Günün planı henüz boş</h3><p>Sağdaki formdan ders ekleyebilir veya geçen haftayı kopyalayabilirsin.</p></div> : dayItems.map((item, index) => {
            const exam = getExamForSubject(item.subject_id); const video = !!(item as any).isVideo; const Icon = video ? PlayCircle : examIcons[exam?.name || ''] || Target
            const color = subjectColor(item.subject_id) || exam?.color || '#7188a7'
            const names = rowNames(item)
            return <div key={item.id} className="plan-row" style={{ '--row-color': color } as CSSProperties}>
              <span className="plan-row-index">{String(index + 1).padStart(2, '0')}</span>
              <span className="plan-row-icon"><Icon size={18} /></span>
              <div className="plan-row-copy"><strong>{names.title}</strong><span>{names.detail || exam?.name || 'Genel çalışma'}</span></div>
              <div className="plan-row-time"><small className={`plan-kind ${video ? 'is-video' : ''}`}>{video ? 'Video' : exam?.name || 'Ders'}</small><strong>{item.planned_minutes ? planDuration(item.planned_minutes) : '—'}</strong></div>
              <button type="button" className="plan-delete" onClick={() => void handleDelete(item.id)} aria-label={`${names.title} planını sil`} title="Plan maddesini sil"><Trash2 size={16} /></button>
            </div>
          })}</div>
          <div className="plan-list-footer"><span>{dayItems.length} çalışma</span><span>Günlük hedef <b>{planDuration(dayTotalMin)}</b></span></div>
        </section>
        <section className="plan-card plan-form-card" aria-labelledby="plan-form-title"><div className="plan-card-head"><div><p className="plan-eyebrow">PLANINA EKLE · {dayNames[selectedDay - 1].toLocaleUpperCase('tr-TR')}</p><h2 id="plan-form-title">Yeni çalışma</h2></div><Plus size={20} /></div>{selectedDay === offDay ? <div className="plan-empty"><p>Dinlenme günü için çalışma eklenemez.</p></div> : formFields}</section>
      </div>
    </div>
  )
}
