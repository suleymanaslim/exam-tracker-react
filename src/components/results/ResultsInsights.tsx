import './insights.css'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import CustomSelect from '../CustomSelect'
import { examHasPoints, examScoreLabel } from '../../lib/examTemplates'
import { groupQuestionChanges, questionComparison } from '../../lib/examAnalytics'
import { buildExamInsights, type InsightDetail, type InsightExam, type InsightMetric, type InsightResult, type InsightType, type InsightWindow } from '../../lib/examInsights'
import InsightSummary from './InsightSummary'
import InsightFeedback from './InsightFeedback'
import TypePicker from './TypePicker'
import TopicHeatmap from './TopicHeatmap'
import RecentChanges from './RecentChanges'

const InsightChart = lazy(() => import('./InsightChart'))

interface Props {
  exams: (InsightExam & { name: string })[]; types: InsightType[]; results: InsightResult[]; details: InsightDetail[]
  examId: string; onExamChange: (id: string) => void; onOpenResult: (id: string) => void
}

// Per-viewer view preferences; storage may be unavailable, so failures are ignored.
const PREFS_KEY = 'results-insights-prefs'
function readPrefs(): { metric: InsightMetric; window: InsightWindow } {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')
    return { metric: raw.metric === 'points' ? 'points' : 'net', window: [3, 5, 10, 'all'].includes(raw.window) ? raw.window : 5 }
  } catch { return { metric: 'net', window: 5 } }
}

export default function ResultsInsights({ exams, types, results, details, examId, onExamChange, onOpenResult }: Props) {
  const [prefs, setPrefs] = useState(readPrefs)
  // Selection is remembered per exam, so switching exams starts from the total.
  const [selection, setSelection] = useState<{ examId: string; ids: string[] }>({ examId, ids: [] })
  const selected = selection.examId === examId ? selection.ids : []
  const setSelected = (ids: string[]) => setSelection({ examId, ids })
  useEffect(() => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)) } catch { /* storage unavailable */ } }, [prefs])

  const exam = exams.find(e => e.id === examId)
  const hasPoints = examHasPoints(exam)
  const insights = useMemo(() => buildExamInsights({ exam, types, results, details, metric: prefs.metric, window: prefs.window }), [exam, types, results, details, prefs])
  const groups = useMemo(() => groupQuestionChanges(questionComparison(results, details, exam, types)), [results, details, exam, types])
  const showTopic = (id: string) => {
    setSelected([id])
    document.getElementById('ri-progress')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const latest = insights.rows.at(-1), previous = insights.rows.at(-2)

  return <div className="ri-root">
    <div className="ri-toolbar">
      <div className="ri-toolbar-exam"><span>Sınav</span><CustomSelect value={examId} onChange={onExamChange} options={exams.map(e => ({ value: e.id, label: e.name }))} /></div>
      {hasPoints && <div className="ri-segment is-metric" role="group" aria-label="Ölçü">
        <button type="button" aria-pressed={insights.metric === 'net'} onClick={() => setPrefs(p => ({ ...p, metric: 'net' }))}>Net</button>
        <button type="button" aria-pressed={insights.metric === 'points'} onClick={() => setPrefs(p => ({ ...p, metric: 'points' }))}>{examScoreLabel(exam)}</button>
      </div>}
    </div>

    {insights.rows.length === 0 ? <p className="ri-empty">Bu sınav için henüz deneme sonucu yok.</p> : <>
      <InsightSummary summary={insights.summary} metric={insights.metric} window={prefs.window} onWindow={window => setPrefs(p => ({ ...p, window }))} latestName={latest?.name} scale={insights.scale} />
      <InsightFeedback items={insights.feedback} count={insights.summary.count} onShowTopic={showTopic} />
      <section className="ri-progress" id="ri-progress" aria-label="Gelişim grafiği">
        <header className="ri-section-head"><div><h3>Gelişim</h3><p>Bir soru türü seç ya da birkaçını karşılaştır. Noktaya tıklayınca deneme detayı açılır.</p></div></header>
        <TypePicker topics={insights.topics} selected={selected} onChange={setSelected} />
        <Suspense fallback={<div className="ri-chart-canvas ri-loading" role="status">Grafik hazırlanıyor…</div>}>
          <InsightChart insights={insights} selected={selected} onOpenResult={onOpenResult} />
        </Suspense>
      </section>
      <TopicHeatmap insights={insights} selected={selected} onSelect={showTopic} />
      <RecentChanges groups={groups} previous={previous} latest={latest} metric={insights.metric} scale={insights.scale} onSelect={showTopic} />
    </>}
  </div>
}
