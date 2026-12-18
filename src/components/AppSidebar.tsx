import './AppSidebar.css'
import { Link } from 'react-router-dom'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  LayoutDashboard, Calendar, CalendarDays, Timer, History, BarChart3, Settings, LogOut,
  BookMarked, Award, PlayCircle, BookOpenCheck, ListChecks, FileJson, ShieldAlert, ChevronRight, ChevronUp,
} from 'lucide-react'
import { preloadRoute } from '../lib/routes'
import { useTimerStore } from '../lib/timerStore'

type Item = { href: string; label: string; icon: LucideIcon }
type Group = { label: string; items: Item[] }

const PIN_KEY = 'sidebar-pinned'

function groups(isAdmin: boolean, canViewMonthlyPlan: boolean): Group[] {
  const list: Group[] = [
    { label: 'Bugün', items: [
      { href: '/', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/study', label: 'Çalışma', icon: Timer },
    ] },
    { label: 'Planlama', items: [
      { href: '/plan', label: 'Haftalık Plan', icon: Calendar },
      ...(canViewMonthlyPlan ? [{ href: '/monthly-plan', label: 'Aylık Plan', icon: CalendarDays }] : []),
      { href: '/videos', label: 'Video Planı', icon: PlayCircle },
      { href: '/questions', label: 'Soru Planı', icon: BookOpenCheck },
    ] },
    { label: 'Takip', items: [
      { href: '/topics', label: 'Konular', icon: BookMarked },
      { href: '/results', label: 'Denemeler', icon: Award },
      { href: '/history', label: 'Geçmiş', icon: History },
      { href: '/stats', label: 'İstatistikler', icon: BarChart3 },
    ] },
  ]
  if (isAdmin) list.push({ label: 'Yönetim', items: [
    { href: '/weekly-review', label: 'Değerlendirme', icon: ListChecks },
    { href: '/weekly-import', label: 'Plan Yükle', icon: FileJson },
    { href: '/admin', label: 'Admin Paneli', icon: ShieldAlert },
  ] })
  return list
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.trim().slice(0, 2)
  return letters.toLocaleUpperCase('tr') || '?'
}

function SidebarTimer() {
  const isRunning = useTimerStore(state => state.isRunning)
  const secondsLeft = useTimerStore(state => state.secondsLeft)
  const mode = useTimerStore(state => state.mode)
  if (!isRunning) return null
  const label = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`
  const text = mode === 'stopwatch' ? 'Çalışıyorsun' : 'Kalan süre'
  return <Link to="/study" className="sb-timer" title={`${text} · ${label}`} aria-label={`Çalışmaya dön, ${mode === 'stopwatch' ? 'çalışılan süre' : 'kalan süre'} ${label}`}>
    <i aria-hidden="true" /><span className="sb-lbl">{text} · <b>{label}</b></span>
  </Link>
}

type Props = {
  navPath: string
  isAdmin: boolean
  canViewMonthlyPlan: boolean
  displayName: string
  email: string
  onLogout: () => void
}

export default function AppSidebar({ navPath, isAdmin, canViewMonthlyPlan, displayName, email, onLogout }: Props) {
  const [pinned, setPinned] = useState(() => { try { return localStorage.getItem(PIN_KEY) === '1' } catch { return false } })
  const [hovered, setHovered] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const meRef = useRef<HTMLDivElement>(null)
  const open = pinned || hovered || menuOpen

  const schedule = (value: boolean, delay: number) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setHovered(value), delay)
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onDown = (event: PointerEvent) => { if (!meRef.current?.contains(event.target as Node)) setMenuOpen(false) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [menuOpen])

  const togglePin = () => {
    const next = !pinned
    setPinned(next)
    if (!next) setHovered(false)
    try { localStorage.setItem(PIN_KEY, next ? '1' : '0') } catch { /* storage unavailable */ }
  }

  const name = displayName.trim() || email.split('@')[0] || 'Profilim'
  const navGroups = groups(isAdmin, canViewMonthlyPlan)
  const starts = navGroups.map((_, g) => navGroups.slice(0, g).reduce((n, group) => n + group.items.length, 0))

  return (
    <aside
      className={`app-sidebar ${open ? 'is-expanded' : 'is-collapsed'}`}
      onMouseEnter={() => schedule(true, 120)}
      onMouseLeave={() => schedule(false, 320)}
      onFocus={() => schedule(true, 0)}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) schedule(false, 320) }}
    >
      <div className="sb-brand">
        <img className="sb-logo" src="/studytracker-logo.png" alt="ExamTracker logosu" width="36" height="36" />
        <span className="sb-lbl"><strong>ExamTracker</strong><small>Çalışma alanın</small></span>
      </div>
      <button type="button" className="sb-pin" onClick={togglePin} aria-pressed={pinned} aria-label={pinned ? 'Kenar çubuğunu daralt' : 'Kenar çubuğunu açık tut'} title={pinned ? 'Daralt' : 'Açık tut'}>
        <ChevronRight size={14} aria-hidden="true" />
      </button>

      <SidebarTimer />

      <nav className="sb-nav" aria-label="Ana gezinme">
        {navGroups.map((group, g) => (
          <div key={group.label} role="group" aria-label={group.label}>
            <p className="sb-cap" aria-hidden="true"><span className="sb-lbl" style={{ '--i': starts[g] } as CSSProperties}>{group.label}</span></p>
            {group.items.map((item, i) => {
              const active = navPath === item.href
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  onMouseEnter={() => preloadRoute(item.href)}
                  onFocus={() => preloadRoute(item.href)}
                  title={open ? undefined : item.label}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`sb-link ${active ? 'is-active' : ''}`}
                >
                  <item.icon size={18} aria-hidden="true" />
                  <span className="sb-lbl" style={{ '--i': starts[g] + i + 1 } as CSSProperties}>{item.label}</span>
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="sb-me" ref={meRef}>
        <div className={`sb-menu ${menuOpen ? 'is-open' : ''}`} role="menu" aria-label="Profil menüsü" hidden={!menuOpen}>
          <div className="sb-who"><b>{name}</b>{email && <span>{email}</span>}</div>
          <Link role="menuitem" to="/settings" onMouseEnter={() => preloadRoute('/settings')} onClick={() => setMenuOpen(false)} aria-current={navPath === '/settings' ? 'page' : undefined}><Settings size={17} aria-hidden="true" />Ayarlar</Link>
          <button role="menuitem" type="button" className="sb-out" onClick={() => { setMenuOpen(false); onLogout() }}><LogOut size={17} aria-hidden="true" />Çıkış Yap</button>
        </div>
        <button type="button" className={`sb-profile ${navPath === '/settings' ? 'is-active' : ''}`} aria-haspopup="menu" aria-expanded={menuOpen} aria-label={`Profil: ${name}. Ayarlar ve çıkış`} title={open ? undefined : name} onClick={() => setMenuOpen(value => !value)}>
          <span className="sb-avatar" aria-hidden="true">{initials(name)}</span>
          <span className="sb-lbl"><b>{name}</b><small>Ayarlar · Çıkış</small></span>
          <ChevronUp className="sb-chev sb-lbl" size={15} aria-hidden="true" />
        </button>
      </div>
    </aside>
  )
}
