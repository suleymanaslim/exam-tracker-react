import { examHasPoints, examTemplateKey } from './examTemplates.ts'

export type InsightMetric = 'net' | 'points'
export type InsightWindow = 3 | 5 | 10 | 'all'
export type TopicStatus = 'focus' | 'watch' | 'good'
export interface InsightExam { id: string; name?: string; base_template_key?: string | null; wrong_penalty: number | null; point_per_net: number }
export interface InsightType { id: string; exam_id: string; name: string; sort_order: number; question_count: number | null }
export interface InsightResult { id: string; exam_id: string; title: string; date: string; created_at: string; is_draft?: boolean }
export interface InsightDetail { result_id: string; question_type_id: string; correct_count: number; incorrect_count: number }

export interface InsightCell { resultId: string; correct: number; incorrect: number; blank: number; total: number; accuracy: number; net: number; value: number }
export interface InsightRow { id: string; order: number; name: string; date: string; correct: number; incorrect: number; blank: number; net: number | null; points: number | null; value: number | null }
export interface TopicInsight {
  id: string; name: string; questionCount: number; cells: (InsightCell | null)[]
  measured: number; correct: number; incorrect: number; blank: number; total: number
  accuracy: number | null; avgValue: number | null; avgLost: number | null; avgLostValue: number | null; avgBlank: number | null
  trend: number | null; recentAccuracy: number | null; earlierAccuracy: number | null; status: TopicStatus; priority: number
}
export interface InsightFeedback { id: string; tone: TopicStatus | 'info'; topicId?: string; title: string; text: string; action?: string }
export interface InsightSummary { count: number; available: number; latest: number | null; previous: number | null; change: number | null; average: number | null; best: InsightRow | null; worst: InsightRow | null; trend: number | null; max: number }
export interface ExamInsights { metric: InsightMetric; scale: number; rows: InsightRow[]; topics: TopicInsight[]; summary: InsightSummary; feedback: InsightFeedback[]; showBlanks: boolean }

const round = (value: number, digits = 2) => { const f = 10 ** digits; return Math.round(value * f) / f }
const mean = (values: number[]) => values.length ? values.reduce((s, v) => s + v, 0) / values.length : null
const pct = (value: number | null) => value == null ? '—' : `%${Math.round(value * 100)}`
const num = (value: number) => value.toLocaleString('tr-TR', { maximumFractionDigits: 1 })
export const isAgsLike = (exam?: { name?: string; base_template_key?: string | null } | null) => exam?.base_template_key === 'ags' || examTemplateKey(exam?.name || '') === 'ags'

function netOf(correct: number, incorrect: number, penalty: number | null) {
  return round(correct - (penalty && penalty > 0 ? incorrect / penalty : 0))
}

/** Least-squares slope per exam; positive means the series is rising. */
export function slope(values: number[]): number | null {
  if (values.length < 2) return null
  const n = values.length, xs = values.map((_, i) => i), mx = (n - 1) / 2, my = mean(values)!
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0)
  return round(xs.reduce((s, x, i) => s + (x - mx) * (values[i] - my), 0) / den)
}

// Type-specific study advice, keyed by a normalized type name.
const ADVICE: [RegExp, string][] = [
  [/akış|bozan|irrelevant/, 'Her cümlenin paragrafın ana fikrine bağlanıp bağlanmadığını kontrol et; konu kayması yapan cümleyi önce işaretle. Günde 10 soru çöz, yanlışların nedenini yaz.'],
  [/paragraf tamamlama/, 'Boşluktan önceki ve sonraki cümlelerin bağlaçlarına ve zamirlerine odaklan. Günde 8–10 soru, her yanlışta bağlantıyı kuran kelimeyi not et.'],
  [/paragraf|reading/, 'Önce soruyu, sonra metni oku; ana fikir, çıkarım ve detay sorularını ayrı takip et. Günde 2 süreli paragraf seti çöz.'],
  [/cümle tamamlama/, 'Bağlaç ve zaman uyumuna bak; seçenekleri cümlenin anlam yönüne göre ele. Günde 15 soru çöz, yanlışları bağlaç türüne göre grupla.'],
  [/kelime|vocab/, 'Yanlış yaptığın kelimeleri kartlara al, her gün 20 kelime tekrar et; phrasal verb ve edat kalıplarını ayrıca çalış.'],
  [/dil bilgisi|grammar/, 'Yanlışlarını konu konu (tense, edat, bağlaç, relative clause) ayır; en çok hata yaptığın iki konunun anlatımını tekrar izleyip 20’şer soru çöz.'],
  [/cloze/, 'Boşluğun öncesini ve sonrasını birlikte oku; önce dil bilgisi, sonra kelime eleme yap. Günde 2 cloze seti çöz.'],
  [/çeviri|translation/, 'Önce özne–yüklem ve zamanı eşleştir, sonra bağlaçlara bak. Günde 10 çeviri sorusu yeterli.'],
  [/diyalog|dialogue/, 'Boşluktan sonraki cevaba bakarak soruyu tahmin et; konuşmanın tonunu takip et. Günde 10 soru çöz.'],
  [/restatement|anlamca|yakın/, 'Cümlenin zamanını, olumsuzluğunu ve neden-sonuç ilişkisini seçeneklerde birebir ara. Günde 10 soru çöz.'],
]
export function topicAdvice(name: string) {
  const key = name.toLocaleLowerCase('tr-TR')
  return ADVICE.find(([pattern]) => pattern.test(key))?.[1] || 'Bu konunun eksik başlıklarını tekrar et ve her gün kısa bir soru seti çöz; yanlışlarının nedenini not al.'
}

export function buildExamInsights(input: {
  exam: InsightExam | undefined; types: InsightType[]; results: InsightResult[]; details: InsightDetail[]
  metric?: InsightMetric; window?: InsightWindow
}): ExamInsights {
  const { exam, details } = input
  const metric: InsightMetric = exam && examHasPoints(exam) ? input.metric || 'net' : 'net'
  const scale = metric === 'points' ? exam?.point_per_net || 1 : 1
  const empty: ExamInsights = { metric, scale, rows: [], topics: [], feedback: [], showBlanks: false,
    summary: { count: 0, available: 0, latest: null, previous: null, change: null, average: null, best: null, worst: null, trend: null, max: 0 } }
  if (!exam) return empty
  const types = input.types.filter(t => t.exam_id === exam.id).sort((a, b) => a.sort_order - b.sort_order)
  const all = input.results.filter(r => r.exam_id === exam.id && !r.is_draft)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.created_at || '').localeCompare(b.created_at || '') || a.id.localeCompare(b.id))
  const windowed = input.window === 'all' || input.window == null ? all : all.slice(-input.window)
  const offset = all.length - windowed.length
  const byResult = new Map<string, Map<string, InsightDetail>>()
  for (const d of details) { const m = byResult.get(d.result_id) || new Map(); m.set(d.question_type_id, d); byResult.set(d.result_id, m) }
  const maxTotal = types.reduce((s, t) => s + (t.question_count || 0), 0)

  const rows: InsightRow[] = windowed.map((r, i) => {
    const answers = [...(byResult.get(r.id)?.values() || [])]
    const correct = answers.reduce((s, d) => s + d.correct_count, 0), incorrect = answers.reduce((s, d) => s + d.incorrect_count, 0)
    const blank = answers.length && maxTotal ? Math.max(0, maxTotal - correct - incorrect) : 0
    const net = answers.length ? Math.max(0, netOf(correct, incorrect, exam.wrong_penalty)) : null
    const points = net == null || !examHasPoints(exam) ? null : round(net * (exam.point_per_net || 1))
    return { id: r.id, order: offset + i + 1, name: r.title, date: r.date, correct, incorrect, blank, net, points, value: metric === 'points' ? points : net }
  })

  const topics: TopicInsight[] = types.map(t => {
    const cells = windowed.map(r => {
      const d = byResult.get(r.id)?.get(t.id)
      if (!d) return null
      const total = t.question_count || d.correct_count + d.incorrect_count
      const net = netOf(d.correct_count, d.incorrect_count, exam.wrong_penalty)
      return { resultId: r.id, correct: d.correct_count, incorrect: d.incorrect_count, blank: Math.max(0, total - d.correct_count - d.incorrect_count),
        total, accuracy: total ? d.correct_count / total : 0, net, value: round(net * scale) }
    })
    const got = cells.filter((c): c is InsightCell => c !== null)
    const correct = got.reduce((s, c) => s + c.correct, 0), incorrect = got.reduce((s, c) => s + c.incorrect, 0)
    const blank = got.reduce((s, c) => s + c.blank, 0), total = got.reduce((s, c) => s + c.total, 0)
    const accuracy = total ? correct / total : null
    const lost = got.map(c => c.total - c.net)
    const half = Math.floor(got.length / 2)
    const earlier = got.length >= 2 ? mean(got.slice(0, half).map(c => c.accuracy)) : null
    const recent = got.length >= 2 ? mean(got.slice(half).map(c => c.accuracy)) : null
    const trend = earlier != null && recent != null ? round(recent - earlier, 4) : null
    return { id: t.id, name: t.name, questionCount: t.question_count || 0, cells, measured: got.length, correct, incorrect, blank, total, accuracy,
      avgValue: got.length ? round(mean(got.map(c => c.value))!) : null, avgLost: got.length ? round(mean(lost)!) : null,
      avgLostValue: got.length ? round(mean(lost)! * scale) : null, avgBlank: got.length ? round(blank / got.length) : null,
      trend, recentAccuracy: recent, earlierAccuracy: earlier, status: 'watch', priority: 0 }
  })

  // Priority blends where points are lost with how weak and how falling a topic is.
  const lostTotal = topics.reduce((s, t) => s + (t.avgLost || 0), 0) || 1
  for (const t of topics) {
    if (t.accuracy == null) { t.priority = -1; continue }
    const share = (t.avgLost || 0) / lostTotal, falling = t.trend != null && t.trend <= -0.1
    t.priority = round(share * 0.6 + (1 - t.accuracy) * 0.4 + (falling ? 0.1 : 0), 4)
    t.status = t.accuracy < 0.7 || (falling && t.accuracy < 0.8) ? 'focus' : t.accuracy >= 0.85 && !falling ? 'good' : 'watch'
  }
  const ranked = topics.filter(t => t.accuracy != null).sort((a, b) => b.priority - a.priority)
  for (const t of ranked.slice(0, 2)) if (t.status === 'watch' && (t.accuracy || 0) < 0.8) t.status = 'focus'

  const values = rows.map(r => r.value).filter((v): v is number => v != null)
  const measuredRows = rows.filter(r => r.value != null)
  const latest = values.at(-1) ?? null, previous = values.at(-2) ?? null
  const summary: InsightSummary = {
    count: rows.length, available: all.length, latest, previous, change: latest != null && previous != null ? round(latest - previous) : null,
    average: values.length ? round(mean(values)!) : null,
    best: measuredRows.reduce<InsightRow | null>((b, r) => !b || r.value! > b.value! ? r : b, null),
    worst: measuredRows.reduce<InsightRow | null>((b, r) => !b || r.value! < b.value! ? r : b, null),
    trend: slope(values), max: round(maxTotal * scale),
  }
  const showBlanks = isAgsLike(exam) && topics.some(t => t.blank > 0)
  return { metric, scale, rows, topics, summary, feedback: buildFeedback(topics, summary, showBlanks, metric, exam.point_per_net || 1), showBlanks }
}

function buildFeedback(topics: TopicInsight[], summary: InsightSummary, showBlanks: boolean, metric: InsightMetric, ppn: number): InsightFeedback[] {
  const out: InsightFeedback[] = []
  const unit = metric === 'points' ? 'puan' : 'net'
  const known = topics.filter(t => t.accuracy != null)
  if (!known.length) return out
  if (summary.count >= 2 && summary.trend != null) {
    const flat = metric === 'points' ? 0.5 * ppn : 0.5
    const dir = summary.trend > flat ? 'yükseliyor' : summary.trend < -flat ? 'düşüyor' : 'yatay gidiyor'
    out.push({ id: 'overall', tone: 'info', title: `Genel gidişat ${dir}`,
      text: `Son ${summary.count} denemede ortalaman ${num(summary.average!)} ${unit}; deneme başına ${summary.trend > 0 ? '+' : ''}${num(summary.trend)} ${unit} değişim var.` })
  }
  const byLoss = [...known].sort((a, b) => (b.avgLost || 0) - (a.avgLost || 0))
  const biggest = byLoss[0]
  if (biggest && (biggest.avgLost || 0) > 0) {
    const gain = metric === 'points' ? `+${num(2 * ppn)} puan` : '+2 net'
    out.push({ id: `loss-${biggest.id}`, tone: 'focus', topicId: biggest.id, title: `En çok ${biggest.name} bölümünde kaybediyorsun`,
      text: `Deneme başına ortalama ${num(biggest.avgLost!)} soru (${num(biggest.avgLostValue!)} ${unit}) burada gidiyor, başarın ${pct(biggest.accuracy)}. Burada 2 soru daha doğru yapmak toplamına ${gain} getirir.`,
      action: topicAdvice(biggest.name) })
  }
  const weakest = [...known].sort((a, b) => a.accuracy! - b.accuracy!)[0]
  if (weakest && weakest.id !== biggest?.id && weakest.accuracy! < 0.8) {
    const rising = weakest.trend != null && weakest.trend >= 0.1
    out.push({ id: `weak-${weakest.id}`, tone: 'focus', topicId: weakest.id, title: `En zayıf bölümün: ${weakest.name} (${pct(weakest.accuracy)})`,
      text: rising ? `Son denemelerde toparlanıyorsun (${pct(weakest.earlierAccuracy)} → ${pct(weakest.recentAccuracy)}), ama hâlâ en düşük başarı burada. Bu ivmeyi kaybetme.`
        : `Bu bölümde her 10 sorudan ${Math.round((1 - weakest.accuracy!) * 10)} tanesini kaçırıyorsun. Bu bölüme yoğunlaş.`,
      action: topicAdvice(weakest.name) })
  }
  const falling = known.filter(t => t.trend != null && t.trend <= -0.1 && !out.some(f => f.topicId === t.id)).sort((a, b) => a.trend! - b.trend!)[0]
  if (falling) out.push({ id: `fall-${falling.id}`, tone: 'watch', topicId: falling.id, title: `${falling.name} düşüşte`,
    text: `Başarın ${pct(falling.earlierAccuracy)} seviyesinden ${pct(falling.recentAccuracy)} seviyesine indi. Kalıcı olmadan bu konuyu tekrar et.`, action: topicAdvice(falling.name) })
  const climbing = known.filter(t => t.trend != null && t.trend >= 0.1 && !out.some(f => f.topicId === t.id)).sort((a, b) => b.trend! - a.trend!)[0]
  if (climbing) out.push({ id: `rise-${climbing.id}`, tone: 'good', topicId: climbing.id, title: `${climbing.name} yükselişte`,
    text: `Başarın ${pct(climbing.earlierAccuracy)} → ${pct(climbing.recentAccuracy)}. Çalışma şeklin işe yarıyor, aynı tempoda devam et.` })
  if (showBlanks) {
    const blanks = known.filter(t => t.blank > 0).sort((a, b) => (b.avgBlank || 0) - (a.avgBlank || 0))[0]
    if (blanks) out.push({ id: `blank-${blanks.id}`, tone: 'watch', topicId: blanks.id, title: `En çok boş: ${blanks.name}`,
      text: `Deneme başına ortalama ${num(blanks.avgBlank!)} soru boş kalıyor. Bu bölümde süre ve konu eksiğini kontrol et; emin olduğun soruları boş bırakma.` })
  }
  const strong = known.filter(t => t.status === 'good')
  if (strong.length) out.push({ id: 'strong', tone: 'good', title: 'Güçlü yanların',
    text: `${strong.map(t => `${t.name} (${pct(t.accuracy)})`).join(', ')}. Bunları korumak için haftada bir kısa tekrar yeterli; asıl zamanı zayıf bölümlere ayır.` })
  return out
}
