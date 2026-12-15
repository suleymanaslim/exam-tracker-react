export interface Tally { correct: number; wrong: number }
const EMPTY: Tally = { correct: 0, wrong: 0 }
export const tallyKey = (sessionId: string) => `examtracker-question-tally:${sessionId}`

/** Live tally for one question session, kept in sessionStorage so a reload keeps the count. */
export function readTally(sessionId: string | null | undefined): Tally {
  if (!sessionId) return EMPTY
  try {
    const value = JSON.parse(sessionStorage.getItem(tallyKey(sessionId)) || 'null') as Partial<Tally> | null
    const count = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0 ? Math.min(n, 100000) : 0
    return value ? { correct: count(value.correct), wrong: count(value.wrong) } : EMPTY
  } catch { return EMPTY }
}
export function clearTally(sessionId: string | null | undefined) {
  if (!sessionId) return
  try { sessionStorage.removeItem(tallyKey(sessionId)) } catch { /* Storage can be unavailable. */ }
}

