import './PageHeader.css'
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

type Props = {
  icon: LucideIcon
  title: ReactNode
  /** One short line under the title: a summary, a date range or a hint. */
  meta?: ReactNode
  /** Buttons on the right. At most one primary (`page-btn is-primary`). */
  children?: ReactNode
  className?: string
}

/** Shared page header: a white card with icon, title, one meta line and actions. */
export default function PageHeader({ icon: Icon, title, meta, children, className = '' }: Props) {
  return (
    <header className={`page-header ${className}`}>
      <span className="page-header-icon" aria-hidden="true"><Icon size={20} /></span>
      <div className="page-header-text">
        <h1 className="page-header-title">{title}</h1>
        {meta && <p className="page-header-meta">{meta}</p>}
      </div>
      {children && <div className="page-header-actions">{children}</div>}
    </header>
  )
}
