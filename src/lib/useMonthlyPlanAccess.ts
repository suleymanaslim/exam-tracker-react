import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { fetchMonthlyPlanAccess, monthlyAccessEvent, monthlyAccessStorage, monthlyPlanAccessError } from './monthlyPlanAccess'
import type { MonthlyPlanAccess } from './monthlyPlanAccess'

// The layout and the monthly plan page mount moments apart; the second one reuses a check made in the
// last couple of seconds. Refresh events (focus, sharing changes) always ask the server again.
const REUSE_MS = 2000
let recent: { at: number, account: string | null, request: ReturnType<typeof fetchMonthlyPlanAccess> } | null = null
function checkAccess(account: string | null, force: boolean) {
  if (!force && recent && recent.account === account && Date.now() - recent.at < REUSE_MS) return recent.request
  const request = fetchMonthlyPlanAccess(supabase)
  recent = { at: Date.now(), account, request }
  request.catch(() => { if (recent?.request === request) recent = null })
  return request
}

export function useMonthlyPlanAccess() {
  const [plans, setPlans] = useState<MonthlyPlanAccess[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const refreshRef = useRef<() => void>(() => {})
  const refresh = useCallback(() => refreshRef.current(), [])
  useEffect(() => {
    let active = true, version = 0
    let account: string | null | undefined
    const load = async (force = true) => {
      const request = ++version
      try {
        const data = await checkAccess(account ?? null, force)
        if (!active || request !== version) return
        setPlans(data); setError(''); setLoading(false); setRevision(previous => previous + 1)
      } catch (error) {
        if (active && request === version) { setPlans([]); setError(monthlyPlanAccessError(error)); setLoading(false) }
      }
    }
    refreshRef.current = () => { void load() }
    const onStorage = (event: StorageEvent) => { if (event.key === monthlyAccessStorage) void load() }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
        const nextAccount = session?.user.id || null
        if (account === nextAccount) return
        account = nextAccount
        version++; setPlans([]); setLoading(true)
        // Do not call Supabase inside its synchronous auth callback.
        queueMicrotask(() => { if (active) void load(false) })
      }
    })
    // Supabase sends INITIAL_SESSION to every new listener, which runs the first check.
    window.addEventListener('focus', refresh); window.addEventListener(monthlyAccessEvent, refresh); window.addEventListener('storage', onStorage)
    return () => { active = false; version++; subscription.unsubscribe(); window.removeEventListener('focus', refresh); window.removeEventListener(monthlyAccessEvent, refresh); window.removeEventListener('storage', onStorage) }
  }, [refresh])
  return { plans, loading, error, revision, refresh }
}
