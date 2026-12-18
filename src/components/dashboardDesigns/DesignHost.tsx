import { lazy, Suspense, useMemo, useState } from 'react'
import './dashboardDesigns.css'
import { useQuestionData } from '../../lib/useQuestionData'
import { analyzeQuestions } from '../../lib/questionAnalytics'
import { localDayKey, mondayOf } from '../../lib/statsPeriod'
import type { DashboardModel, DesignKey } from './model'

const designs = {
  klasik: lazy(() => import('./KlasikBento')),
  odak: lazy(() => import('./OdakBento')),
  akis: lazy(() => import('./AkisBento')),
  kadran: lazy(() => import('./KadranBento')),
  mozaik: lazy(() => import('./MozaikBento')),
}

export default function DesignHost({ design, model }: { design: Exclude<DesignKey, 'current'>; model: Omit<DashboardModel, 'questions'> }) {
  const source = useQuestionData()
  const [week] = useState(() => localDayKey(mondayOf(new Date())))
  const data = useMemo(() => analyzeQuestions(source.plans, source.logs, week), [source.plans, source.logs, week])
  const questions = { loading: source.loading, error: source.error, solved: data.solved, target: data.target, progress: data.progress, remaining: data.remaining, today: data.today, retry: source.retry }
  const Design = designs[design]
  return <Suspense fallback={<div className="dd-muted" role="status">Tasarım yükleniyor…</div>}><Design model={{ ...model, questions }} /></Suspense>
}
