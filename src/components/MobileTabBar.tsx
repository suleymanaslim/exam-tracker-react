import './MobileTabBar.css'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  LayoutDashboard, Calendar, CalendarDays, Timer, BarChart3, UserRound, PlayCircle, BookOpenCheck,
  Award, BookMarked, History, Settings, ShieldAlert, LogOut, type LucideIcon,
} from 'lucide-react'
import { preloadRoute } from '../lib/routes'

type SheetLink = { href: string; label: string; hint?: string; icon: LucideIcon }
type Sheet = 'plan' | 'me'

interface Props {
  navPath: string
  isAdmin: boolean
  canViewMonthlyPlan: boolean
  onLogout: () => void
}

// Mobile tab bar: four tabs around a raised "Çalış" button; Plan and Profil open a bottom sheet.
export default function MobileTabBar({ navPath, isAdmin, canViewMonthlyPlan, onLogout }: Props) {
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLButtonElement | null>(null)

  const planLinks: SheetLink[] = [
    { href: '/plan', label: 'Haftalık Plan', hint: 'Gün gün çalışmaların', icon: Calendar },
    { href: '/videos', label: 'Video Planı', hint: 'Haftanın videoları', icon: PlayCircle },
    { href: '/questions', label: 'Soru Planı', hint: 'Soru hedeflerin', icon: BookOpenCheck },
    ...(canViewMonthlyPlan ? [{ href: '/monthly-plan', label: 'Aylık Plan', hint: 'Ayın hedefleri', icon: CalendarDays }] : []),
  ]
  const meLinks: SheetLink[] = [
    { href: '/results', label: 'Denemeler', icon: Award },
    { href: '/topics', label: 'Konular', icon: BookMarked },
    { href: '/history', label: 'Geçmiş', icon: History },
    { href: '/settings', label: 'Ayarlar', icon: Settings },
    ...(isAdmin ? [{ href: '/admin', label: 'Admin', icon: ShieldAlert }] : []),
  ]
  const planActive = planLinks.some(link => link.href === navPath)
  const meActive = meLinks.some(link => link.href === navPath)

  // Close the sheet whenever the page changes.
  const [shownPath, setShownPath] = useState(navPath)
  if (shownPath !== navPath) { setShownPath(navPath); setSheet(null) }

  useEffect(() => {
    if (!sheet) return
    sheetRef.current?.querySelector<HTMLElement>('a,button')?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheet])

  function close() {
    setSheet(null)
    openerRef.current?.focus()
  }
  function toggle(next: Sheet, button: HTMLButtonElement) {
    openerRef.current = button
    setSheet(current => current === next ? null : next)
  }

  const tab = (active: boolean) => `mtab-item${active ? ' is-active' : ''}`
  const links = sheet === 'plan' ? planLinks : meLinks

  return <>
    <div className={`mtab-scrim${sheet ? ' is-open' : ''}`} onClick={close} aria-hidden="true" />
    <div ref={sheetRef} className={`mtab-sheet${sheet ? ' is-open' : ''}`} role="dialog" aria-modal="true" aria-label={sheet === 'plan' ? 'Plan sayfaları' : 'Profil'} hidden={!sheet}>
      <div className="mtab-grab" />
      <h2>{sheet === 'plan' ? 'PLAN' : 'PROFİL'}</h2>
      {links.map(link => <Link key={link.href} to={link.href} className={navPath === link.href ? 'is-current' : ''} aria-current={navPath === link.href ? 'page' : undefined} onClick={() => setSheet(null)} onFocus={() => preloadRoute(link.href)}>
        <span className="mtab-sheet-icon"><link.icon size={18} aria-hidden="true" /></span>
        <span>{link.label}{link.hint && <small>{link.hint}</small>}</span>
      </Link>)}
      {sheet === 'me' && <button type="button" className="is-out" onClick={() => { setSheet(null); onLogout() }}>
        <span className="mtab-sheet-icon"><LogOut size={18} aria-hidden="true" /></span><span>Çıkış yap</span>
      </button>}
    </div>

    <nav className="mtab md:hidden" aria-label="Alt menü">
      <Link to="/" className={tab(navPath === '/')} aria-current={navPath === '/' ? 'page' : undefined} onTouchStart={() => preloadRoute('/')}>
        <LayoutDashboard aria-hidden="true" /><span>Ana Sayfa</span>
      </Link>
      <button type="button" className={tab(planActive || sheet === 'plan')} aria-expanded={sheet === 'plan'} aria-haspopup="dialog" onClick={event => toggle('plan', event.currentTarget)}>
        <Calendar aria-hidden="true" /><span>Plan</span>
      </button>
      <Link to="/study" className={`mtab-fab${navPath === '/study' ? ' is-active' : ''}`} aria-current={navPath === '/study' ? 'page' : undefined} onTouchStart={() => preloadRoute('/study')}>
        <span className="mtab-fab-icon"><Timer aria-hidden="true" /></span><span>Çalış</span>
      </Link>
      <Link to="/stats" className={tab(navPath === '/stats')} aria-current={navPath === '/stats' ? 'page' : undefined} onTouchStart={() => preloadRoute('/stats')}>
        <BarChart3 aria-hidden="true" /><span>İstatistik</span>
      </Link>
      <button type="button" className={tab(meActive || sheet === 'me')} aria-expanded={sheet === 'me'} aria-haspopup="dialog" onClick={event => toggle('me', event.currentTarget)}>
        <UserRound aria-hidden="true" /><span>Profil</span>
      </button>
    </nav>
  </>
}
