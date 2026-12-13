import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  buildSuggestedPlan, fillPrompt, findSubject, lastWeekCompletion, levelOptions, mondayKey, normName, parseWeeklyPlan,
  remainingBySubject, weeklyInsights, DEFAULT_PLANNER_PROMPT,
} from '../src/lib/weeklyPlanner.ts'

const ctx = () => ({
  user_id: 'u', week_start: '2026-12-07',
  study: { window_days: 28, days_studied: 10, total_minutes: 2400, avg_minutes_per_studied_day: 240, per_day: [] },
  subjects: [
    { id: 'tarih', name: 'Tarih', exam: 'MEB-AGS', exam_date: '2027-07-12', minutes_28d: 600, last_studied: '2026-12-05' },
    { id: 'mevzuat', name: 'Mevzuat Bilgisi', exam: 'MEB-AGS', exam_date: '2027-07-12', minutes_28d: 300, last_studied: '2026-12-04' },
    { id: 'tarihYds', name: 'Tarih', exam: 'YDS', exam_date: null, minutes_28d: 0, last_studied: null },
  ],
  video_resources: [
    { id: 'tv', subject_id: 'tarih', name: 'Tarih Video', total_videos: 40, watched: 10, remaining: 30, scheduled_ahead: 0, backlog: 2, avg_minutes: 30 },
    { id: 'mv', subject_id: 'mevzuat', name: 'Mevzuat Video', total_videos: 20, watched: 18, remaining: 2, scheduled_ahead: 0, backlog: 0, avg_minutes: 25 },
  ],
  question_sources: [
    { id: 'b1', subject_id: 'tarih', name: 'Tarih Kitap A', type: 'soru_bankasi', total_questions: 100, already_solved: 0, solved: 70, remaining: 30, status: 'active', order: 1 },
    { id: 'b2', subject_id: 'tarih', name: 'Tarih Kitap B', type: 'soru_bankasi', total_questions: 500, already_solved: 0, solved: 0, remaining: 500, status: 'active', order: 2 },
    { id: 'b0', subject_id: 'tarih', name: 'Eski Kitap', type: 'soru_bankasi', total_questions: 50, already_solved: 0, solved: 50, remaining: 0, status: 'finished', order: 0 },
  ],
  last_week: { videos: [{ subject_id: 'tarih', planned: 10, watched: 9 }], questions: [{ subject_id: 'tarih', target: 100, solved: 90 }] },
  this_week: { videos: [], questions: [] },
  question_pace: { minutes: 150, questions: 100 },
  last_import: null,
})

test('i+1/i+2/i+3 çalışılan gün ortalamasının üstünde, 15 dakikaya yuvarlı', () => {
  assert.deepEqual(levelOptions(ctx()).map(o => o.minutes), [270, 285, 315])
  const weak = { ...ctx(), last_week: { videos: [{ subject_id: 'tarih', planned: 10, watched: 3 }], questions: [] } }
  assert.equal(lastWeekCompletion(weak), 0.3)
  assert.deepEqual(levelOptions(weak).map(o => o.minutes), [255, 270, 270], 'yetişilemeyen haftada artış yarıya iner')
  const empty = { ...ctx(), study: { ...ctx().study, days_studied: 1, avg_minutes_per_studied_day: 600 } }
  assert.equal(levelOptions(empty)[0].minutes, 135, 'veri azsa 2 saat varsayılır')
})

test('öneri her gün aynı süreyi kullanır, kalan videoyu aşmaz ve biten kitaptan sıradakine geçer', () => {
  const { plan, notes } = buildSuggestedPlan(ctx(), { level: 'i+2' })
  assert.equal(plan.week_start, '2026-12-07')
  assert.equal(plan.daily_minutes, 285)
  const dates = new Set([...plan.videos, ...plan.questions].map(x => x.date))
  assert.ok([...dates].every(d => d >= '2026-12-07' && d <= '2026-12-12'), 'Pazar boş')
  const mevzuat = plan.videos.filter(v => v.resource === 'Mevzuat Video').reduce((s, v) => s + v.count, 0)
  assert.ok(mevzuat <= 2)
  // Aynı ad iki sınavda olduğundan exam yazılır.
  assert.ok(plan.videos.filter(v => v.subject === 'Tarih').every(v => v.exam === 'MEB-AGS'))
  const fromA = plan.questions.filter(q => q.source === 'Tarih Kitap A').reduce((s, q) => s + q.target, 0)
  assert.equal(fromA, 30, 'Kitap A yalnızca kalan 30 soru kadar')
  assert.ok(plan.questions.some(q => q.source === 'Tarih Kitap B'))
  assert.ok(!plan.questions.some(q => q.source === 'Eski Kitap'))
  assert.ok(notes.some(n => /Kitap A.*Kitap B/.test(n.text)))
  // Aynı ders/gün/konu çakışmaz (SQL tarafı bunu hata sayar).
  const keys = plan.questions.map(q => `${q.subject}|${q.exam}|${q.date}|${q.topic}`)
  assert.equal(new Set(keys).size, keys.length)
  // Ertesi gün kuralı: Pazartesi videosu olan ders Salı soru alır.
  const monday = new Set(plan.videos.filter(v => v.date === '2026-12-07').map(v => v.subject))
  const tuesday = new Set(plan.questions.filter(q => q.date === '2026-12-08').map(q => q.subject))
  assert.ok([...monday].some(s => tuesday.has(s)))
  // Gün başı video süresi bütçeyi yarım video payından fazla aşmaz.
  for (const d of dates) {
    const minutes = plan.videos.filter(v => v.date === d).reduce((s, v) => s + v.count * (v.resource === 'Mevzuat Video' ? 25 : 30), 0)
    assert.ok(minutes <= 285 * 0.5 + 30, `${d}: ${minutes}`)
  }
})

test('JSON çözümleme, ad normalleştirme ve kalanlar', async () => {
  const example = await readFile(new URL('../docs/weekly-plan.example.json', import.meta.url), 'utf8')
  assert.equal(parseWeeklyPlan(example).error, null)
  assert.equal(parseWeeklyPlan('```json\n' + example + '\n```').error, null, 'kod bloğu temizlenir')
  assert.match(parseWeeklyPlan('{ bozuk').error, /okunamadı/)
  assert.match(parseWeeklyPlan('{"week_start":"7 Aralık"}').error, /week_start/)
  assert.equal(normName('  TARİH  Ders '), normName('tarih ders'))
  assert.equal(findSubject(ctx(), 'tarih'), null, 'iki sınavda aynı ad belirsiz')
  assert.equal(findSubject(ctx(), 'TARİH', 'AGS').id, 'tarih')
  assert.equal(mondayKey('2026-12-10'), '2026-12-07')
  assert.equal(mondayKey('2026-12-13'), '2026-12-07')

  const rows = remainingBySubject(ctx(), {
    format: 'examtracker.weekly-plan', version: 1, week_start: '2026-12-07',
    resources: [{ subject: 'Tarih', exam: 'AGS', name: 'Tarih Kitap C', total_questions: 200 }],
    videos: [{ date: '2026-12-07', subject: 'Tarih', exam: 'AGS', resource: 'tarih video', count: 4 }],
    questions: [{ date: '2026-12-08', subject: 'Tarih', exam: 'AGS', target: 40, source: 'Tarih Kitap B' }, { date: '2026-12-08', subject: 'Mevzuat Bilgisi', target: 20 }],
  })
  const tarih = rows.find(r => r.subjectId === 'tarih')
  assert.deepEqual([tarih.videos[0].planned, tarih.videos[0].after, tarih.videos[0].minutesAfter], [4, 26, 780])
  assert.equal(tarih.sources.find(s => s.name === 'Tarih Kitap B').after, 460)
  assert.equal(tarih.sources.find(s => s.name === 'Tarih Kitap C').isNew, true)
  assert.equal(rows.find(r => r.subjectId === 'mevzuat').unsourcedQuestions, 20)
})

test('önceki haftadan öneriler ve prompt doldurma', () => {
  const text = weeklyInsights(ctx(), '2026-12-03').map(i => i.text).join('\n')
  assert.match(text, /ortalaması 4 sa/)
  assert.match(text, /%90/)
  assert.match(text, /Kitap A.*30 soru kaldı/)
  assert.match(text, /Mevzuat Bilgisi: aktif soru kaynağı yok/)
  assert.match(text, /izlenmemiş 2 video/)
  assert.match(text, /MEB-AGS \(2027-07-12\)/)
  const prompt = fillPrompt(DEFAULT_PLANNER_PROMPT, { WEEK_START: '2026-12-07', LEVEL: 'i+2', DAILY_MINUTES: 285, STUDY_DAYS: 6, SUGGESTIONS: '-', CONTEXT_JSON: '{}', SCHEMA_EXAMPLE: '{}' })
  assert.doesNotMatch(prompt, /\{\{/)
  assert.match(prompt, /Seviye: i\+2/)
})

test('plan preview +/- steps videos by 1 and questions by multiples of 5 within import limits', async () => {
  const { adjustPlanAmount, stepPlanAmount } = await import('../src/lib/weeklyPlanner.ts')
  assert.equal(stepPlanAmount('video', 2, 1), 3)
  assert.equal(stepPlanAmount('video', 1, -1), 1)
  assert.equal(stepPlanAmount('video', 50, 1), 50)
  assert.equal(stepPlanAmount('question', 20, 1), 25)
  assert.equal(stepPlanAmount('question', 22, 1), 25)
  assert.equal(stepPlanAmount('question', 22, -1), 20)
  assert.equal(stepPlanAmount('question', 5, -1), 1)
  assert.equal(stepPlanAmount('question', 1, 1), 5)
  const plan = { format: 'examtracker.weekly-plan', version: 1, week_start: '2026-12-07',
    videos: [{ date: '2026-12-07', subject: 'Tarih', count: 2 }, { date: '2026-12-08', subject: 'Coğrafya', count: 1 }],
    questions: [{ date: '2026-12-07', subject: 'Tarih', target: 20, topic: 'Osmanlı' }] }
  const more = adjustPlanAmount(plan, 'video', 0, 1)
  assert.equal(more.videos[0].count, 3)
  assert.equal(plan.videos[0].count, 2, 'original plan is not mutated')
  assert.deepEqual(more.videos[1], plan.videos[1])
  assert.deepEqual(more.questions, plan.questions)
  const fewer = adjustPlanAmount(plan, 'question', 0, -1)
  assert.equal(fewer.questions[0].target, 15)
  assert.equal(fewer.questions[0].topic, 'Osmanlı')
  assert.equal(adjustPlanAmount(plan, 'video', 1, -1), null, 'already at the minimum')
  assert.equal(adjustPlanAmount(plan, 'video', 9, 1), null, 'missing row')
})

test('preview rows can be removed and added before saving', async () => {
  const { removePlanRow, addPlanRow } = await import('../src/lib/weeklyPlanner.ts')
  const plan = { format: 'examtracker.weekly-plan', version: 1, week_start: '2026-12-07', videos: [{ date: '2026-12-07', subject: 'Tarih', count: 2 }], questions: [{ period: 'week', date: '2026-12-07', subject: 'Tarih', target: 40 }, { period: 'day', date: '2026-12-08', subject: 'Coğrafya', target: 20 }] }
  const removed = removePlanRow(plan, 'question', 0)
  assert.deepEqual(removed.questions.map(q => q.subject), ['Coğrafya'])
  assert.equal(plan.questions.length, 2)
  assert.equal(removePlanRow(plan, 'video', 5), null)
  assert.deepEqual(removePlanRow(plan, 'video', 0).videos, [])
  const added = addPlanRow(plan, { kind: 'question', value: { period: 'day', date: '2026-12-09', subject: 'Tarih', target: 0 } })
  assert.equal(added.questions.at(-1).target, 1)
  assert.equal(addPlanRow(plan, { kind: 'video', value: { date: '2026-12-09', subject: 'Tarih', resource: 'X', count: 99 } }).videos.at(-1).count, 50)
})
