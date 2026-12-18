import { CalendarDays, Flame, ListChecks, PieChart } from 'lucide-react'
import './bento.css'
import type { DashboardModel } from './model'
import { duration, greeting, percent } from './model'
import { ReportButtons, Ring, VocabTools } from './parts'
import { CommunityTile, ExamChips, FeatureTile, NextTask, QuestionsTile, ReviewTile, StreakDays, SubjectBars, TaskList, Tile, WeekBars } from './tiles'

export default function OdakBento({ model: m }: { model: DashboardModel }) {
  const pct = m.today.planned > 0 ? percent(m.today.studied, m.today.planned) : 0
  return <div className="dd bn bn-odak">
    <header className="bn-greeting bn-full"><div><p className="bn-date">{m.dateLabel}</p><h1>{greeting()}, {m.name}</h1></div></header>
    <Tile className="o-next is-ink" label="Sıradaki görev"><NextTask model={m} /></Tile>
    <Tile className="o-ring" title="Bugün" icon={CalendarDays}>
      <div className="bn-ring-row"><Ring value={pct} size={104} stroke={11} color="#4269a8" track="#e3e9f0" label={`Bugünkü hedefin yüzde ${pct} tamamlandı`}><b className="bn-ring-value">%{pct}</b></Ring>
        <div><strong className="bn-mid">{duration(m.today.studied)}</strong><span className="bn-note">{m.today.planned ? `${duration(m.today.planned)} hedeften` : 'hedef yok'}</span></div></div>
    </Tile>
    <FeatureTile model={m} className="o-feature is-accent" />
    <QuestionsTile model={m} className="o-q" ring={false} />
    <Tile className="o-streak" title="Seri" icon={Flame}><strong className="bn-big is-small">{m.streak}<small> gün</small></strong><StreakDays model={m} /></Tile>
    <Tile className="o-tasks" title={`Bugünün planı · ${m.tasks.filter(t => t.done).length}/${m.tasks.length}`} icon={ListChecks} action={<button type="button" className="bn-link" onClick={m.openPlan}>Planı aç</button>}><TaskList model={m} /></Tile>
    <Tile className="o-week" title="Bu hafta" icon={CalendarDays}><WeekBars model={m} /></Tile>
    <Tile className="o-subjects" title="Ders dağılımı" icon={PieChart} action={<ReportButtons model={m} />}><SubjectBars model={m} /><ExamChips model={m} /></Tile>
    <ReviewTile model={m} className="o-review" />
    <CommunityTile model={m} className="bn-full" />
    <div className="bn-full bn-vocab"><VocabTools model={m} /></div>
  </div>
}
