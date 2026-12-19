import './EmptyPreview.css'
import type { ReactNode } from 'react'

type Props = {
  /** What the blurred sample in the background looks like. */
  variant: 'bars' | 'table' | 'cards'
  title: string
  text: string
  /** One action: a Link or a button with the `page-btn is-primary` classes. */
  action?: ReactNode
  className?: string
}

const BARS = [30, 55, 42, 70, 48, 82, 64, 90, 58, 76, 96, 72]

/** Empty state that shows a blurred example of what the page will hold, with one action on top. */
export default function EmptyPreview({ variant, title, text, action, className = '' }: Props) {
  return (
    <div className={`empty-preview is-${variant} ${className}`}>
      <div className="empty-preview-sample" aria-hidden="true">
        {variant === 'bars' && <div className="empty-preview-bars">{BARS.map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div>}
        {variant === 'table' && <div className="empty-preview-rows">{[78, 62, 88, 54, 70, 66].map((w, i) => <div key={i}><b /><span style={{ width: `${w}%` }} /><em /></div>)}</div>}
        {variant === 'cards' && <div className="empty-preview-cards">{[64, 72, 81].map((net, i) => <div key={i}><span /><strong>{net}</strong><div className="empty-preview-meter"><i style={{ width: `${net}%` }} /></div></div>)}</div>}
      </div>
      <div className="empty-preview-over">
        <div>
          <strong>{title}</strong>
          <p>{text}</p>
          {action}
        </div>
      </div>
    </div>
  )
}
