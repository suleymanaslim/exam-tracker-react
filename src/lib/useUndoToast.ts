import { useCallback, useEffect, useRef, useState } from 'react'

export interface UndoEntry { id: number; message: string; undo: () => Promise<boolean> }
export const UNDO_TIMEOUT_MS = 6000

/** One pending undo at a time; a new action replaces the previous offer. */
export function useUndoToast(timeout = UNDO_TIMEOUT_MS) {
  const [entry, setEntry] = useState<UndoEntry | null>(null)
  const [busy, setBusy] = useState(false)
  const timer = useRef(0)
  const counter = useRef(0)
  const dismiss = useCallback(() => { window.clearTimeout(timer.current); setEntry(null) }, [])
  const offer = useCallback((message: string, undo: () => Promise<boolean>) => {
    window.clearTimeout(timer.current)
    const id = ++counter.current
    setEntry({ id, message, undo })
    timer.current = window.setTimeout(() => setEntry(current => current?.id === id ? null : current), timeout)
  }, [timeout])
  const run = useCallback(async () => {
    if (!entry || busy) return
    window.clearTimeout(timer.current)
    setBusy(true)
    try { if (await entry.undo()) setEntry(current => current?.id === entry.id ? null : current) }
    finally { setBusy(false) }
  }, [entry, busy])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return { entry, busy, offer, dismiss, run }
}
