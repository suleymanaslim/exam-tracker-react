import { RotateCcw, X } from 'lucide-react'
import type { UndoEntry } from '../lib/useUndoToast'
import './UndoToast.css'

interface Props { entry: UndoEntry | null; busy: boolean; onUndo: () => void; onDismiss: () => void }

export default function UndoToast({ entry, busy, onUndo, onDismiss }: Props) {
  return <div className="undo-toast-region" role="status" aria-live="polite" data-print-remove>
    {entry && <div className="undo-toast" key={entry.id}>
      <span>{entry.message}</span>
      <button type="button" className="undo-toast-action" onClick={onUndo} disabled={busy}><RotateCcw size={14} aria-hidden="true" />{busy ? 'Geri alınıyor…' : 'Geri al'}</button>
      <button type="button" className="undo-toast-close" onClick={onDismiss} aria-label="Bildirimi kapat" disabled={busy}><X size={15} aria-hidden="true" /></button>
    </div>}
  </div>
}
