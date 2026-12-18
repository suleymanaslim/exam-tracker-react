import { CalendarDays, Flame, ListChecks } from 'lucide-react'
import './bento.css'
import type { DashboardModel } from './model'
import { duration, greeting } from './model'
import { VocabTools } from './parts'
import { CommunityTile, DayStrip, FeatureTile, MapTile, QuestionsTile, ReviewTile, StreakDays, TaskList, Tile, TodaySummary, WeekBars } from './tiles'

export default function AkisBento({ model: m }: { model: DashboardModel }) {
  return <div className="dd bn bn-akis">
    <Tile className="bn-hero bn-full a-flow" label="Gün akışı">
      <div className="a-flow-top">
        <div><p className="bn-date">{m.dateLabel}</p><h1>{greeting()}, <span>{m.name}</span></h1></div>
        <TodaySummary model={m} />
      </div>
      <DayStrip model={m} />
      {m.tasks.length > 0 && <p className="bn-note">Her blok planlanan süresi kadar geniş; dolu kısım bugün çalıştığın süre. Bloğa basınca çalışma başlar.</p>}
    </Tile>
    <FeatureTile model={m} className="is-accent" />
    <Tile title="Seri" icon={Flame}><strong className="bn-big is-small">{m.streak}<small> gün</small></strong><StreakDays model={m} /></Tile>
    <QuestionsTile model={m} ring={false} />
    <Tile title="Haftalık hedef" icon={CalendarDays}><strong className="bn-big is-small">{m.week.percent === null ? '—' : `%${m.week.percent}`}</strong><p className="bn-note">{duration(m.week.studied)} / {duration(m.week.planned)}</p></Tile>
    <Tile className="a-tasks" title="Görev listesi" icon={ListChecks} action={<button type="button" className="bn-link" onClick={m.openPlan}>Planı aç</button>}><TaskList model={m} /></Tile>
    <Tile className="a-week" title="Haftanın ritmi" icon={CalendarDays}><WeekBars model={m} /></Tile>
    <MapTile model={m} className="a-map" />
    <ReviewTile model={m} className="a-review" />
    <CommunityTile model={m} className="a-community" podium={false} />
    <div className="bn-full bn-vocab"><VocabTools model={m} /></div>
  </div>
}
