import { Check, ChevronDown, Copy, Download, FileJson, Play } from 'lucide-react'
import type { DashboardModel, DesignKey } from './model'
import { DESIGNS, duration } from './model'

export function Ring({ value, size = 120, stroke = 10, color = 'currentColor', track = 'rgba(127,140,160,.18)', children, label }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode; label?: string }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r
  return <div className="dd-ring" style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, Math.max(0, value)) / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} className="dd-ring-arc" />
    </svg>
    {children && <div className="dd-ring-center">{children}</div>}
  </div>
}

export function DesignSwitcher({ value, onChange }: { value: DesignKey; onChange: (key: DesignKey) => void }) {
  return <nav className="dd-switcher" aria-label="Pano tasarımı önizlemesi">
    <span>Tasarım önizleme</span>
    <div>{DESIGNS.map(design => <button key={design.key} type="button" title={design.hint} aria-pressed={value === design.key} onClick={() => onChange(design.key)}>{design.label}</button>)}</div>
  </nav>
}

export function QuickStart({ model, open, onToggle }: { model: DashboardModel; open: boolean; onToggle: () => void }) {
  const q = model.quick
  return <div className="dd-quick">
    <button type="button" className="dd-quick-toggle" aria-expanded={open} onClick={onToggle}><Play size={14} /> Plansız çalışma başlat <ChevronDown size={14} /></button>
    {open && <div className="dd-quick-form">
      <label>Sınav<select aria-label="Sınav" value={q.exam} onChange={e => q.setExam(e.target.value)}><option value="">Sınav seç</option>{q.exams.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
      <label>Ders<select aria-label="Ders" value={q.subject} disabled={!q.exam} onChange={e => q.setSubject(e.target.value)}><option value="">Ders seç</option>{q.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Kaynak<select aria-label="Kaynak" value={q.resource} disabled={!q.subject} onChange={e => q.setResource(e.target.value)}><option value="">Kaynak (isteğe bağlı)</option>{q.resources.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      <label>Hazır sayaç<select aria-label="Oturum" disabled={q.presetLocked} value={q.preset} onChange={e => q.setPreset(e.target.value)}>{q.presets.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
      {q.error && <p role="alert">{q.error}</p>}
      <button type="button" className="dd-quick-go" disabled={!q.subject || q.disabled} onClick={q.start}><Play size={14} /> Çalışmaya başla</button>
    </div>}
  </div>
}

export function CountdownSelect({ model, className = '' }: { model: DashboardModel; className?: string }) {
  const c = model.countdown
  return <select className={`dd-countdown-select ${className}`} aria-label="Geri sayım sınavı" value={c.value} onChange={e => c.set(e.target.value)}>
    {c.options.length === 0 && <option value="">Sınav yok</option>}
    {c.options.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
  </select>
}

export function ReportButtons({ model }: { model: DashboardModel }) {
  return <div className="dd-report">
    <button type="button" disabled={model.report.busy} onClick={() => model.report.export('pdf')}><Download size={14} /> PDF</button>
    <button type="button" disabled={model.report.busy} onClick={() => model.report.export('json')}><FileJson size={14} /> JSON</button>
  </div>
}

export function CommunityList({ model, limit }: { model: DashboardModel; limit?: number }) {
  const c = model.community
  const rows = limit ? c.entries.slice(0, limit) : c.entries
  return <>
    <div className="dd-community">{rows.length === 0 ? <p className="dd-empty">Bugünün ilk çalışması henüz kaydedilmedi.</p> : rows.map((u, i) => <div key={u.user_id}>
      <button type="button" className="dd-community-row" aria-expanded={c.expanded === u.user_id} onClick={() => c.toggle(u.user_id)}>
        <span className="dd-rank">{i + 1}</span>
        <span className="dd-copy"><strong>{u.name}</strong>{u.message && <span>{u.message}</span>}</span>
        <b>{duration(u.total)}</b><ChevronDown size={14} />
      </button>
      {c.expanded === u.user_id && <div className="dd-user-details">{Object.entries(u.details).map(([k, mins]) => <div key={k}><span>{k}</span><b>{duration(Number(mins))}</b></div>)}</div>}
    </div>)}</div>
    {c.sharing && <CommunityMessage model={model} />}
  </>
}

export function CommunityMessage({ model }: { model: DashboardModel }) {
  const c = model.community
  return <form className="dd-message" onSubmit={e => { e.preventDefault(); c.save() }}>
    <input aria-label="Günlük durum mesajı" placeholder="Bugün için bir not bırak…" value={c.message} onChange={e => c.setMessage(e.target.value)} />
    <button type="submit" disabled={c.saving} aria-label="Durum mesajını kaydet"><Check size={16} /></button>
  </form>
}

export function VocabTools({ model }: { model: DashboardModel }) {
  const v = model.vocab
  if (!v.enabled) return null
  return <details className="dd-vocab"><summary>YKS / YDT kelime araçları</summary><p>Paylaşmak istediğin günün kelimelerini kopyala.</p>
    <div><select aria-label="Kelime günü" value={v.value} onChange={e => v.set(e.target.value ? Number(e.target.value) : '')}><option value="">Gün seç</option>{v.days.map(d => <option key={d} value={d}>Day {d}</option>)}</select>
      <button type="button" onClick={v.copy} disabled={!v.value}><Copy size={15} /> Kopyala</button></div>
  </details>
}

export function QuestionMeter({ model, compact = false }: { model: DashboardModel; compact?: boolean }) {
  const q = model.questions
  if (q.loading) return <span className="dd-muted" role="status">Sorular yükleniyor…</span>
  if (q.error) return <button type="button" className="dd-link" onClick={q.retry}>Soruları tekrar yükle</button>
  return <div className={`dd-qmeter${compact ? ' is-compact' : ''}`}>
    <div><strong>{q.solved.toLocaleString('tr-TR')}</strong><span>{q.target ? ` / ${q.target.toLocaleString('tr-TR')} soru` : ' soru çözüldü'}</span></div>
    {q.target > 0 && <div className="dd-bar" role="progressbar" aria-label="Soru hedefi ilerlemesi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={q.progress ?? 0}><i style={{ width: `${q.progress ?? 0}%` }} /></div>}
    <small>{q.target ? `${q.remaining.toLocaleString('tr-TR')} kalan · ` : ''}bugün {q.today.toLocaleString('tr-TR')}</small>
  </div>
}
