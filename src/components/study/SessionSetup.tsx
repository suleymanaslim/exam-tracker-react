import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { pomodoroMode, type PomodoroPreset } from '../../lib/pomodoroPresets'
import { BookOpenCheck, Brain, ChevronDown, FileCheck2, History, ListChecks, Settings2, Timer, X } from 'lucide-react'
import type { Exam, Subject, Resource, PomodoroSettings, SessionMode, SelectionSource } from './types'

interface Props {
  mode: SessionMode
  source: SelectionSource
  examId: string
  subjectId: string
  resourceId: string
  exams: Exam[]
  subjects: Subject[]
  playlists: Resource[]
  settings: PomodoroSettings
  blocks: number
  presets: PomodoroPreset[]
  selectedPresetId: string
  presetBusy: boolean
  presetError: string
  recentSubjectIds?: string[]
  questionTaskCount?: number
  onPreset: (id: string) => void
  onSource: (source: SelectionSource) => void
  onTimedMockExam: () => void
  onMode: (mode: SessionMode) => void
  onExam: (id: string) => void
  onSubject: (id: string) => void
  onResource: (id: string) => void
  onBlocks: (count: number) => void
  onSetting: (key: keyof PomodoroSettings, value: number) => void
  /** Phones: opens the task list, which sits in a bottom sheet there. */
  onOpenTasks?: () => void
}

const MODES = [
  { key: 'focus', label: 'Odak', hint: 'Pomodoro / kesintisiz', icon: Brain },
  { key: 'stopwatch', label: 'Kronometre', hint: 'Serbest süre', icon: Timer },
  { key: 'questions', label: 'Soru çöz', hint: 'Süre + soru sayısı', icon: BookOpenCheck },
  { key: 'mock', label: 'Deneme çöz', hint: 'Süreli deneme', icon: FileCheck2 },
] as const

export default function SessionSetup({ mode, source, examId, subjectId, resourceId, exams, subjects, playlists, settings, blocks, presets, selectedPresetId, presetBusy, presetError, recentSubjectIds = [], questionTaskCount = 0, onPreset, onSource, onMode, onExam, onSubject, onResource, onBlocks, onSetting, onTimedMockExam, onOpenTasks }: Props) {
  const family = mode === 'questions' ? 'questions' : mode === 'stopwatch' ? 'stopwatch' : 'focus'
  const subject = subjects.find(item => item.id === subjectId)
  const exam = exams.find(item => item.id === examId)
  const [changingSubject, setChangingSubject] = useState(false)
  // Mod/sayaç seçimi sürekli ekranda durmasın: özet satırı + isteğe bağlı açılan panel.
  const [setupOpen, setSetupOpen] = useState(false)
  const activePreset = presets.find(preset => preset.id === selectedPresetId)
  const ActiveIcon = MODES.find(option => option.key === family)!.icon
  const summary = family === 'stopwatch' ? { title: 'Kronometre', meta: 'Süre sınırı yok, istediğinde bitir' }
    : family === 'questions' ? { title: 'Soru çöz', meta: 'Süre tutulur, bitince soru sayısını girersin' }
    : mode === 'manual' ? { title: 'Odak · Kesintisiz', meta: `${blocks * settings.long_focus_minutes} dk, molasız` }
    : { title: `Odak · ${activePreset?.name || 'Pomodoro'}`, meta: activePreset ? `${activePreset.focusMinutes} dk odak · ${activePreset.breakMinutes ? `${activePreset.breakMinutes} dk mola` : 'molasız'}` : '' }
  const showPicker = !subject || changingSubject
  const recent = recentSubjectIds.map(id => subjects.find(item => item.id === id)).filter((item): item is Subject => !!item && item.id !== subjectId).slice(0, 3)
  const examColor = (id: string) => exams.find(item => item.id === id)?.color || 'var(--study-accent)'
  const pickSubject = (item: Subject) => { if (item.exam_id !== examId) onExam(item.exam_id); onSubject(item.id); setChangingSubject(false) }

  return <div className="study-session-setup">
    <div className={`study-setup-summary ${setupOpen ? 'is-open' : ''} ${family === 'questions' ? 'is-question' : ''}`}>
      <span className="study-setup-summary-icon"><ActiveIcon size={17} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1"><strong>{summary.title}</strong><small>{summary.meta}</small></span>
      <button type="button" className="study-setup-toggle" aria-expanded={setupOpen} aria-controls="study-setup-panel" onClick={() => setSetupOpen(value => !value)} aria-label={setupOpen ? 'Kapat' : 'Mod / sayaç değiştir'}>
        {setupOpen ? 'Kapat' : <><span className="study-toggle-long">Mod / sayaç değiştir</span><span className="study-toggle-short">Değiştir</span></>} <ChevronDown size={14} aria-hidden="true" className={setupOpen ? 'rotate-180' : ''} />
      </button>
    </div>
    {setupOpen && <div id="study-setup-panel" className="study-setup-panel">
    <div className="study-mode-cards" role="group" aria-label="Çalışma modu">
      {MODES.map(option => {
        const Icon = option.icon
        const selected = option.key !== 'mock' && family === option.key
        return <button type="button" key={option.key} aria-pressed={option.key === 'mock' ? undefined : selected}
          className={`study-mode-card ${selected ? 'is-selected' : ''} ${option.key === 'questions' ? 'is-question' : ''}`}
          onClick={() => { if (option.key === 'mock') onTimedMockExam(); else { if (family !== option.key) onMode(option.key === 'focus' ? pomodoroMode(selectedPresetId) : option.key); if (option.key !== 'focus') setSetupOpen(false) } }}>
          <Icon size={18} aria-hidden="true" />
          <span className="study-mode-card-label">{option.label}</span>
          <span className="study-mode-card-hint">{option.hint}</span>
        </button>
      })}
    </div>

    {family === 'focus' && <div className="study-setup-block">
      <div className="study-setup-label"><span>Sayaç</span>
        <span className="flex items-center gap-1">
          <Link to="/settings?tab=pomodoro" className="study-quiet-link rounded-md px-1.5 py-1 text-[11px]">Sayaç ekle / düzenle</Link>
          <details className="study-options-drawer">
            <summary className="study-quiet-link flex min-h-7 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-xs" aria-label="Odak ve mola sürelerini düzenle" title="Süre ayarları"><Settings2 size={13} /></summary>
            <div className="study-options-content">
              {([{ key: 'short_focus_minutes', label: 'Kısa odak (dk)' }, { key: 'short_break_minutes', label: 'Kısa mola (dk)' }, { key: 'long_focus_minutes', label: 'Uzun odak (dk)' }, { key: 'long_break_minutes', label: 'Uzun mola (dk)' }] as const).map(field => <label key={field.key}>{field.label}<input type="number" min="1" max="180" value={settings[field.key]} onChange={event => { const value = Number(event.target.value); if (Number.isFinite(value) && Number.isInteger(value) && value >= 1 && value <= 180) onSetting(field.key, value) }} /></label>)}
            </div>
          </details>
        </span>
      </div>
      <div className="study-chip-row" role="radiogroup" aria-label="Hazır Pomodoro sayacı" aria-disabled={presetBusy}>
        {presets.map(preset => {
          const checked = mode !== 'manual' && selectedPresetId === preset.id
          return <button type="button" role="radio" key={preset.id} data-preset-id={preset.id} aria-checked={checked} disabled={presetBusy}
            className={`study-chip ${checked ? 'is-selected' : ''}`}
            onClick={() => { if (preset.id !== selectedPresetId) onPreset(preset.id); else if (mode === 'manual') onMode(pomodoroMode(preset.id)); setSetupOpen(false) }}>
            <span className="study-chip-title">{preset.name}</span>
            <span className="study-chip-meta">{preset.focusMinutes} dk · {preset.breakMinutes ? `${preset.breakMinutes} dk mola` : 'molasız'}</span>
          </button>
        })}
        <button type="button" role="radio" aria-checked={mode === 'manual'} className={`study-chip ${mode === 'manual' ? 'is-selected' : ''}`} onClick={() => onMode('manual')}>
          <span className="study-chip-title">Kesintisiz</span>
          <span className="study-chip-meta">Molasız odak</span>
        </button>
      </div>
      {mode === 'manual' && <div className="study-chip-row mt-2" role="radiogroup" aria-label="Kesintisiz odak süresi">
        {[1, 2, 3, 4, 5].map(count => <button type="button" role="radio" key={count} aria-checked={blocks === count} className={`study-chip study-chip-small ${blocks === count ? 'is-selected' : ''}`} onClick={() => { onBlocks(count); setSetupOpen(false) }}>{count * settings.long_focus_minutes} dk</button>)}
      </div>}
    </div>}
    </div>}
    {presetError && <p role="alert" className="mt-2 text-xs text-red-700">{presetError}</p>}

    {family === 'questions' && source === 'free' && questionTaskCount > 0 && <p className="study-setup-note"><span className="study-desktop-only">Soldaki</span><span className="study-phone-only">Görev listesindeki</span> <strong>Soru görevleri</strong>nden planlı bir hedef seçersen çözümün o hedefe kaydedilir.{onOpenTasks && <button type="button" className="study-open-tasks study-phone-only" onClick={onOpenTasks}><ListChecks size={15} aria-hidden="true" />Soru görevlerini aç</button>}</p>}

    <div className="study-setup-block">
      <div className="study-setup-label"><span>Ne çalışacaksın?</span>
        <div className="study-source-picker flex items-center gap-1" role="group" aria-label="Çalışma kaynağı">
          {([{ key: 'plan', label: 'Planlı görev' }, { key: 'free', label: 'Serbest çalışma' }] as const).map(option => <button type="button" key={option.key} aria-pressed={source === option.key} onClick={() => onSource(option.key)} className={source === option.key ? 'is-selected' : ''}>{option.label}</button>)}
        </div>
      </div>
      {source === 'plan' && <div className="study-setup-note study-plan-pick">
        <p>{subject ? <>Seçili görev: <strong>{subject.name}</strong></> : <><span className="study-desktop-only">Soldaki listeden bugünkü planından bir görev seç.</span><span className="study-phone-only">Bugünkü planından bir görev seç.</span></>}</p>
        {onOpenTasks && <button type="button" className="study-open-tasks study-phone-only" onClick={onOpenTasks}><ListChecks size={15} aria-hidden="true" />{subject ? 'Görevi değiştir' : 'Görev seç'}</button>}
      </div>}
      {source === 'free' && <div className="study-free-selection">
        {!showPicker && subject && <div className="study-selected-subject" style={{ '--chip-color': examColor(subject.exam_id) } as CSSProperties}>
          <span className="study-chip-dot" aria-hidden="true" />
          <span className="min-w-0 flex-1"><strong className="block truncate">{subject.name}</strong><small>{exam?.name}</small></span>
          <button type="button" className="study-quiet-link rounded-md px-2 py-1 text-xs font-medium" onClick={() => setChangingSubject(true)}>Değiştir</button>
        </div>}
        {showPicker && <>
          {recent.length > 0 && <div className="mb-2">
            <span className="study-mini-label"><History size={11} aria-hidden="true" /> Son çalışılanlar</span>
            <div className="study-chip-row">{recent.map(item => <button type="button" key={item.id} className="study-chip study-chip-small" style={{ '--chip-color': examColor(item.exam_id) } as CSSProperties} onClick={() => pickSubject(item)}><span className="study-chip-dot" aria-hidden="true" />{item.name}</button>)}</div>
          </div>}
          <span className="study-mini-label" id="study-exam-label">Sınav</span>
          <div className="study-chip-row" role="radiogroup" aria-labelledby="study-exam-label">
            {exams.map(item => <button type="button" role="radio" key={item.id} aria-checked={examId === item.id} className={`study-chip study-chip-small ${examId === item.id ? 'is-selected' : ''}`} style={{ '--chip-color': item.color || 'var(--study-accent)' } as CSSProperties} onClick={() => onExam(item.id)}><span className="study-chip-dot" aria-hidden="true" />{item.name}</button>)}
            {exams.length === 0 && <span className="text-xs text-[var(--study-muted)]">Henüz sınav yok. Konular sayfasından ekleyebilirsin.</span>}
          </div>
          {examId && <>
            <span className="study-mini-label mt-2" id="study-subject-label">Ders</span>
            <div className="study-chip-row study-chip-scroll" role="radiogroup" aria-labelledby="study-subject-label">
              {subjects.filter(item => item.exam_id === examId).map(item => <button type="button" role="radio" key={item.id} aria-checked={subjectId === item.id} className={`study-chip study-chip-small ${subjectId === item.id ? 'is-selected' : ''}`} style={{ '--chip-color': exam?.color || 'var(--study-accent)' } as CSSProperties} onClick={() => pickSubject(item)}>{item.name}</button>)}
            </div>
          </>}
          {subject && changingSubject && <button type="button" className="study-quiet-link mt-2 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs" onClick={() => setChangingSubject(false)}><X size={12} /> Vazgeç</button>}
        </>}
        {subject && playlists.length > 0 && <label className="study-playlist-select mt-3 block">Oynatma listesi <span className="font-normal">(isteğe bağlı)</span><select value={playlists.some(resource => resource.id === resourceId) ? resourceId : ''} onChange={event => onResource(event.target.value)}><option value="">Liste seç</option>{playlists.map((resource, index) => <option key={resource.id} value={resource.id}>{subject?.name}{playlists.length > 1 ? ` · Liste ${index + 1}` : ''}{resource.total_videos ? ` · ${resource.total_videos} video` : ''}</option>)}</select></label>}
      </div>}
    </div>
  </div>
}
