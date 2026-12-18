import { CalendarDays, Flame } from 'lucide-react'
import './dashboardBase.css'
import './bento.css'
import type { DashboardModel } from './model'
import { greeting } from './model'
import { VocabTools } from './parts'
import { CommunityTile, FeatureTile, MapTile, QuestionsTile, ReviewTile, StreakDays, TaskList, Tile, TodaySummary, WeekBars } from './tiles'

export default function DashboardBento({ model: m }: { model: DashboardModel }) {
  return <div className="dd bn bn-klasik">
    <Tile className="bn-hero k-today" label="Bugün">
      <p className="bn-date">{m.dateLabel}</p>
      <h1>{greeting()}, <span>{m.name}</span></h1>
      <TodaySummary model={m} />
      <TaskList model={m} />
    </Tile>
    <FeatureTile model={m} className="k-feature is-accent" />
    <Tile className="k-streak" title="Seri" icon={Flame}>
      <strong className="bn-big">{m.streak}<small> gün</small></strong>
      <p className="bn-note">{m.today.studied > 0 ? `Bugün kayıtta. Yarın ${m.streak + 1}. gün.` : 'Seriyi korumak için bugün bir oturum yeter.'}</p>
      <StreakDays model={m} />
    </Tile>
    <Tile className="k-week" title="Bu hafta" icon={CalendarDays}><WeekBars model={m} /></Tile>
    <QuestionsTile model={m} className="k-q" />
    <MapTile model={m} className="k-map" />
    <ReviewTile model={m} className="k-review" />
    <CommunityTile model={m} className="bn-full" />
    <div className="bn-full bn-vocab"><VocabTools model={m} /></div>
  </div>
}
