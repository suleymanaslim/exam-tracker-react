import test from 'node:test'
import assert from 'node:assert/strict'
import { buildWeeklyReview, buildReviewExport, extractPlanJson, fillReviewPrompt, DEFAULT_REVIEW_PROMPT, istanbulDay, videoWatched } from '../src/lib/weeklyReview.ts'

const WEEK = '2026-12-07' // Pazartesi
const NOW = new Date('2026-12-10T15:00:00+03:00') // Perşembe öğleden sonra

const base = () => ({
  exams: [{ id: 'e1', name: 'AGS' }],
  subjects: [{ id: 'eb', name: 'Eğitim Bilimleri', exam_id: 'e1' }, { id: 'tr', name: 'Tarih', exam_id: 'e1' }, { id: 'sy', name: 'Sayısal Yetenek', exam_id: 'e1' }],
  resources: [
    { id: 'ebv', subject_id: 'eb', name: 'Eğitim Bilimleri Video', avg_video_duration: 40 },
    { id: 'ebq', subject_id: 'eb', name: 'Mevlüt Gündüz Soru' },
    { id: 'trv', subject_id: 'tr', name: 'MEB AGS Tarih Video Ders Notları', avg_video_duration: 180 },
  ],
  sessions: [
    { id: 's1', subject_id: 'eb', resource_id: 'ebv', started_at: '2026-12-07T09:00:00+03:00', duration_minutes: 90 },
    { id: 's2', subject_id: 'eb', resource_id: 'ebv', started_at: '2026-12-07T14:00:00+03:00', duration_minutes: 30 },
    { id: 's3', subject_id: 'tr', resource_id: 'trv', started_at: '2026-12-08T23:30:00+03:00', duration_minutes: 60 },
    // UTC'de 9 Aralık 21:30 = İstanbul'da 10 Aralık 00:30 → Perşembe
    { id: 's4', subject_id: 'sy', resource_id: null, started_at: '2026-12-09T21:30:00Z', duration_minutes: 45 },
    { id: 'old', subject_id: 'sy', resource_id: null, started_at: '2026-12-01T10:00:00+03:00', duration_minutes: 99 },
  ],
  videos: [
    { id: 'v1', resource_id: 'ebv', date: '2026-12-07', video_count: 3, watched_count: 3, is_completed: true },
    { id: 'v2', resource_id: 'trv', date: '2026-12-08', video_count: 1, watched_count: 0, watch_parts_total: 3, watch_parts_done: 2 },
    { id: 'v3', resource_id: 'ebv', date: '2026-12-09', video_count: 2, watched_count: 0 },
    { id: 'v4', resource_id: 'ebv', date: '2026-12-12', video_count: 2, watched_count: 0 },
  ],
  questionPlans: [
    { id: 'q1', subject_id: 'eb', resource_id: 'ebq', date: '2026-12-08', period: 'day', target_questions: 40, note: 'Gelişim' },
    { id: 'q2', subject_id: 'tr', resource_id: null, date: '2026-12-09', period: 'day', target_questions: 30, note: null },
    { id: 'qw', subject_id: 'sy', resource_id: null, date: '2026-12-07', period: 'week', target_questions: 100, note: 'Problemler' },
  ],
  questionResults: [
    { id: 'r1', question_plan_id: 'q1', solved_questions: 40, correct_questions: 30, wrong_questions: 10, created_at: '2026-12-08T20:00:00+03:00' },
    { id: 'r2', question_plan_id: 'q2', solved_questions: 10, created_at: '2026-12-10T10:00:00+03:00' },
    { id: 'r3', question_plan_id: 'qw', solved_questions: 35, created_at: '2026-12-10T11:00:00+03:00' },
    { id: 'del', question_plan_id: 'q2', solved_questions: 20, created_at: '2026-12-09T10:00:00+03:00', deleted_at: '2026-12-09T11:00:00Z' },
  ],
  weeklyPlans: [], planItems: [],
  notes: [{ day: '2026-12-09', note: 'Hastaydı, dinlendi.' }],
})

test('istanbul day boundaries and split videos', () => {
  assert.equal(istanbulDay('2026-12-09T21:30:00Z'), '2026-12-10')
  assert.equal(videoWatched({ id: 'x', resource_id: 'r', date: 'd', video_count: 1, watch_parts_total: 3, watch_parts_done: 2 }), 0)
  assert.equal(videoWatched({ id: 'x', resource_id: 'r', date: 'd', video_count: 2, watched_count: 1, is_completed: true }), 2)
})

test('days collect sessions, video and question statuses', () => {
  const r = buildWeeklyReview(base(), WEEK, NOW)
  const [mon, tue, wed, thu, fri, , sun] = r.days
  assert.equal(mon.minutes, 120); assert.equal(mon.sessions.length, 1); assert.equal(mon.sessions[0].count, 2)
  assert.equal(mon.videos[0].status, 'done'); assert.equal(mon.status, 'good'); assert.equal(mon.plannedMinutes, 120)
  assert.equal(tue.minutes, 60); assert.equal(tue.videos[0].status, 'missed'); assert.equal(tue.questions[0].status, 'done'); assert.equal(tue.status, 'partial')
  assert.equal(tue.questions[0].correct, 30)
  assert.equal(wed.minutes, 0); assert.equal(wed.status, 'missed'); assert.equal(wed.note, 'Hastaydı, dinlendi.')
  assert.equal(wed.questions[0].solved, 10); assert.equal(wed.questions[0].status, 'partial')
  assert.equal(thu.minutes, 45); assert.equal(thu.solvedThatDay, 45); assert.equal(thu.status, 'today')
  assert.equal(thu.extraSolves.length, 2) // Çarşamba hedefine ve haftalık hedefe Perşembe girilen çözümler
  assert.equal(fri.future, true); assert.equal(fri.status, 'upcoming'); assert.equal(sun.status, 'upcoming')
})

test('totals, carryover and weekly questions', () => {
  const r = buildWeeklyReview(base(), WEEK, NOW)
  assert.equal(r.totals.minutes, 225); assert.equal(r.totals.studyDays, 3); assert.equal(r.totals.avgPerStudyDay, 75)
  assert.equal(r.totals.videosPlanned, 6); assert.equal(r.totals.videosWatched, 3); assert.equal(r.totals.weekOpen, true)
  assert.equal(r.weeklyQuestions[0].solved, 35); assert.equal(r.weeklyQuestions[0].status, 'upcoming')
  assert.deepEqual(r.carry.videos.map(v => [v.date, v.remaining]), [['2026-12-08', 1], ['2026-12-09', 2]])
  assert.deepEqual(r.carry.questions.map(q => [q.date, q.remaining]), [['2026-12-09', 20]]) // haftalık hedef hafta bitmeden devretmez
  const eb = r.subjects.find(s => s.id === 'eb')
  assert.equal(eb.videosPlanned, 5); assert.equal(eb.questionSolved, 40); assert.equal(eb.accuracy, 0.75)
})

test('suggestions explain capacity, carryover and missed days', () => {
  const r = buildWeeklyReview(base(), WEEK, NOW)
  const ids = r.suggestions.map(s => s.id)
  assert.ok(ids.includes('capacity')); assert.ok(ids.includes('carry')); assert.ok(ids.includes('missed-days'))
  assert.match(r.suggestions.find(s => s.id === 'carry').title, /3 video \+ 20 soru/)
  const empty = buildWeeklyReview({ ...base(), sessions: [], videos: [], questionPlans: [], questionResults: [] }, WEEK, NOW)
  assert.ok(empty.suggestions.some(s => s.id === 'no-study'))
  const closed = buildWeeklyReview(base(), WEEK, new Date('2026-12-15T10:00:00+03:00'))
  assert.equal(closed.totals.videosPlanned, 8); assert.equal(closed.totals.weekOpen, false)
  assert.ok(closed.carry.questions.some(q => q.period === 'week' && q.remaining === 65))
  const future = buildWeeklyReview(base(), '2026-12-14', NOW)
  assert.equal(future.suggestions[0].id, 'not-started')
})

test('export and prompt carry the review, notes and next week', () => {
  const r = buildWeeklyReview(base(), WEEK, NOW)
  const json = buildReviewExport(r, { video_resources: [] })
  assert.equal(json.sonraki_hafta.baslangic, '2026-12-14')
  assert.equal(json.gunler[2].koc_yorumu, 'Hastaydı, dinlendi.')
  assert.equal(json.gunler[1].sorular[0].kaynak, 'Mevlüt Gündüz Soru')
  assert.equal(json.ozet.plan_uyumu_yuzde, Math.round(r.totals.completion * 100))
  assert.ok(!JSON.stringify(json).includes('"id"'))
  const prompt = fillReviewPrompt(DEFAULT_REVIEW_PROMPT, r, json)
  assert.ok(prompt.includes('"week_start": "2026-12-14"'))
  assert.ok(prompt.includes('2026-12-07 – 2026-12-13'))
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(prompt))
})

test('plan JSON is extracted from a Claude answer', () => {
  const answer = 'Değerlendirme...\n```json\n{"format":"examtracker.weekly-plan","version":1,"week_start":"2026-12-14","videos":[]}\n```\nBitti.'
  assert.equal(JSON.parse(extractPlanJson(answer)).week_start, '2026-12-14')
  assert.equal(JSON.parse(extractPlanJson('{"week_start":"2026-12-14","questions":[]}')).week_start, '2026-12-14')
  assert.equal(extractPlanJson('JSON yok'), null)
})

test('empty days, unplanned work and exam/resource totals', () => {
  const data = base()
  data.exams.push({ id: 'e2', name: 'YDS' })
  data.subjects.push({ id: 'en', name: 'İngilizce', exam_id: 'e2' })
  data.resources.push({ id: 'env', subject_id: 'en', name: 'YDS Kelime Video' })
  data.sessions.push(
    { id: 'x1', subject_id: 'tr', resource_id: 'trv', started_at: '2026-12-10T09:00:00+03:00', duration_minutes: 20 },
    { id: 'x2', subject_id: 'en', resource_id: 'env', started_at: '2026-12-08T10:00:00+03:00', duration_minutes: 50 },
    { id: 'x3', subject_id: 'en', resource_id: 'env', started_at: '2026-12-10T10:00:00+03:00', duration_minutes: 25 },
  )
  const r = buildWeeklyReview(data, WEEK, NOW)
  const [mon, tue, , thu] = r.days
  assert.equal(mon.sessions[0].extra, false) // videosu olan ders planlı sayılır
  assert.equal(thu.sessions.find(s => s.subjectId === 'sy')?.extra ?? false, false) // haftalık soru hedefi var
  assert.equal(thu.sessions.find(s => s.subjectId === 'tr').extra, true)
  assert.equal(tue.extraMinutes, 50); assert.equal(thu.extraMinutes, 45)
  assert.equal(r.totals.extraMinutes, 95)
  assert.deepEqual(r.totals.emptyDays, ['2026-12-09'])
  const yds = r.examTimes.find(e => e.exam === 'YDS')
  assert.equal(yds.minutes, 75); assert.equal(yds.studyDays, 2)
  assert.deepEqual(yds.resources.map(x => [x.resource, x.minutes, x.sessions]), [['YDS Kelime Video', 75, 2]])
  assert.equal(r.examTimes.find(e => e.exam === 'AGS').minutes, 245)
  const json = buildReviewExport(r, { video_resources: [] })
  assert.equal(json.ozet.plan_disi_calisma_dk, 95)
  assert.deepEqual(json.ozet.bos_gecen_gunler, ['2026-12-09'])
  assert.ok(json.sinav_ve_kaynak_sureleri.some(e => e.sinav === 'YDS'))
})
