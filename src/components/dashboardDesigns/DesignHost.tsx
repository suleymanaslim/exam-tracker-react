import { lazy, Suspense, useMemo } from 'react'
import './dashboardDesigns.css'
import { useQuestionData } from '../../lib/useQuestionData'
import { analyzeQuestions } from '../../lib/questionAnalytics'
import { localDayKey, mondayOf } from '../../lib/statsPeriod'
import type { DashboardModel, DesignKey } from './model'

const designs = {
  kokpit: lazy(() => import('./KokpitDesign')),
  bento: lazy(() => import('./BentoDesign')),
  gorev: lazy(() => import('./GorevDesign')),
  gazete: lazy(() => import('./GazeteDesign')),
  yorunge: lazy(() => import('./YorungeDesign')),
}

export default function DesignHost({ design, model }: { design: Exclude<DesignKey, 'current'>; model: Omit<DashboardModel, 'questions'> }) {
  const source = useQuestionData()
  const [week] = useMemo(() => [localDayKey(mondayOf(new Date()))], [])
  const data = useMemo(() => analyzeQuestions(source.plans, source.logs, week), [source.plans, source.logs, week])
  const questions = { loading: source.loading, error: source.error, solved: data.solved, target: data.target, progress: data.progress, remaining: data.remaining, today: data.today, retry: source.retry }
  const Design = designs[design]
  return <Suspense fallback={<div className="dd-muted" role="status">Tasarım yükleniyor…</div>}><Design model={{ ...model, questions }} /></Suspense>
}
