import { useState } from 'react'
import { CalendarDays, Flame } from 'lucide-react'
import './bento.css'
import type { DashboardModel } from './model'
import { greeting } from './model'
import { QuickStart, VocabTools } from './parts'
import { CommunityTile, Dial, FeatureTile, MapTile, QuestionsTile, ReviewTile, StreakDays, Tile, WeekBars } from './tiles'

export default function KadranBento({ model: m }: { model: DashboardModel }) {
  const [quick, setQuick] = useState(false)
  return <div className="dd bn bn-kadran">
    <Tile className="bn-hero c-dial" label="Bugünün kadranı">
      <p className="bn-date">{m.dateLabel}</p>
      <h1>{greeting()}, <span>{m.name}</span></h1>
      <Dial model={m} />
      <QuickStart model={m} open={quick} onToggle={() => setQuick(v => !v)} />
    </Tile>
    <FeatureTile model={m} className="is-accent" />
    <QuestionsTile model={m} />
    <Tile className="c-week" title="Bu hafta" icon={CalendarDays}><WeekBars model={m} /></Tile>
    <Tile title="Seri" icon={Flame}><strong className="bn-big is-small">{m.streak}<small> gün</small></strong><p className="bn-note">{m.today.studied > 0 ? 'Bugün kayıtta.' : 'Bugün bir oturum seriyi korur.'}</p><StreakDays model={m} /></Tile>
    <ReviewTile model={m} limit={3} />
    <MapTile model={m} className="c-map" />
    <CommunityTile model={m} className="c-community" podium={false} />
    <div className="bn-full bn-vocab"><VocabTools model={m} /></div>
  </div>
}
