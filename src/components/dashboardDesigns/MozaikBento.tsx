import { Award, CalendarDays, Flame, ListChecks, PieChart, Timer } from 'lucide-react'
import './bento.css'
import type { DashboardModel } from './model'
import { duration, greeting, percent } from './model'
import { ReportButtons, VocabTools } from './parts'
import { Badges, CommunityTile, ExamChips, FeatureTile, QuestionsTile, ReviewTile, StreakDays, SubjectBars, TaskList, Tile, WeekBars } from './tiles'

export default function MozaikBento({ model: m }: { model: DashboardModel }) {
  const pct = m.today.planned > 0 ? percent(m.today.studied, m.today.planned) : null
  return <div className="dd bn bn-mozaik">
    <Tile className="z-hello is-ink" label="Karşılama">
      <p className="bn-date">{m.dateLabel}</p>
      <h1>{greeting()},<br />{m.name}</h1>
      <p className="z-streak"><Flame size={16} /> {m.streak} günlük seri</p>
    </Tile>
    <FeatureTile model={m} className="is-accent" />
    <Tile title="Bugün" icon={Timer}><strong className="bn-big is-small">{pct === null ? '—' : `%${pct}`}</strong><p className="bn-note">{duration(m.today.studied)} / {m.today.planned ? duration(m.today.planned) : 'hedef yok'}</p><div className="bn-meter"><i style={{ width: `${pct ?? 0}%` }} /></div></Tile>
    <Tile title="Hafta" icon={CalendarDays}><strong className="bn-big is-small">{m.week.percent === null ? '—' : `%${m.week.percent}`}</strong><p className="bn-note">{duration(m.week.studied)}</p><div className="bn-meter"><i style={{ width: `${Math.min(100, m.week.percent ?? 0)}%` }} /></div></Tile>
    <QuestionsTile model={m} ring={false} />
    <Tile className="z-tasks" title={`Bugün · ${m.tasks.filter(t => t.done).length}/${m.tasks.length}`} icon={ListChecks} action={<button type="button" className="bn-link" onClick={m.openPlan}>Planı aç</button>}><TaskList model={m} compact /></Tile>
    <Tile className="z-week" title="Haftalık ritim" icon={CalendarDays}><WeekBars model={m} showPace={false} /><StreakDays model={m} /></Tile>
    <Tile className="z-badges" title="Rozetler" icon={Award}><Badges model={m} /></Tile>
    <Tile className="z-subjects" title="Dersler" icon={PieChart} action={<ReportButtons model={m} />}><SubjectBars model={m} /><ExamChips model={m} /></Tile>
    <ReviewTile model={m} className="z-review" limit={3} />
    <CommunityTile model={m} className="bn-full" podium={false} />
    <div className="bn-full bn-vocab"><VocabTools model={m} /></div>
  </div>
}
