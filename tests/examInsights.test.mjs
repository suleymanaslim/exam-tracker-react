import test from 'node:test'
import assert from 'node:assert/strict'
import { buildExamInsights, slope, topicAdvice } from '../src/lib/examInsights.ts'

const yds = { id: 'yds', name: 'YDS', base_template_key: 'yds', wrong_penalty: null, point_per_net: 1.25 }
const ags = { id: 'ags', name: 'AGS', base_template_key: 'ags', wrong_penalty: 4, point_per_net: 1 }
const type = (exam, id, name, count, order) => ({ id, exam_id: exam, name, question_count: count, sort_order: order })
const result = (exam, id, date, draft = false) => ({ id, exam_id: exam, title: id, date, created_at: `${date}T10:00:00Z`, is_draft: draft })
const answer = (result, type, c, i) => ({ result_id: result, question_type_id: type, correct_count: c, incorrect_count: i })
const ydsTypes = [type('yds', 'par', 'Paragraf', 20, 0), type('yds', 'abc', 'Akış Bozan Cümle', 5, 1), type('yds', 'cev', 'Çeviri', 6, 2)]
const ydsResults = [result('yds', 'r1', '2026-10-01'), result('yds', 'r2', '2026-10-08'), result('yds', 'r3', '2026-10-15'), result('yds', 'r4', '2026-10-22'), result('yds', 'draft', '2026-10-29', true)]
const ydsAnswers = [
  answer('r1', 'par', 16, 4), answer('r1', 'abc', 3, 2), answer('r1', 'cev', 6, 0),
  answer('r2', 'par', 15, 5), answer('r2', 'abc', 2, 3), answer('r2', 'cev', 6, 0),
  answer('r3', 'par', 14, 6), answer('r3', 'abc', 4, 1), answer('r3', 'cev', 5, 1),
  answer('r4', 'par', 13, 7), answer('r4', 'abc', 4, 1), answer('r4', 'cev', 6, 0),
]

test('window keeps the newest exams in chronological order and skips drafts', () => {
  const insight = buildExamInsights({ exam: yds, types: ydsTypes, results: ydsResults, details: ydsAnswers, window: 3 })
  assert.deepEqual(insight.rows.map(r => r.id), ['r2', 'r3', 'r4'])
  assert.deepEqual(insight.rows.map(r => r.order), [2, 3, 4])
  assert.equal(insight.summary.available, 4)
})

test('points metric scales values and the summary', () => {
  const insight = buildExamInsights({ exam: yds, types: ydsTypes, results: ydsResults, details: ydsAnswers, metric: 'points', window: 'all' })
  assert.equal(insight.rows[0].value, 31.25)
  assert.equal(insight.summary.max, 38.75)
  assert.equal(insight.topics[0].avgLostValue, 6.88)
})

test('biggest loss and weakest topic become focus feedback with advice', () => {
  const insight = buildExamInsights({ exam: yds, types: ydsTypes, results: ydsResults, details: ydsAnswers, window: 'all' })
  const par = insight.topics.find(t => t.id === 'par'), abc = insight.topics.find(t => t.id === 'abc'), cev = insight.topics.find(t => t.id === 'cev')
  assert.equal(par.status, 'focus'); assert.equal(abc.status, 'focus'); assert.equal(cev.status, 'good')
  assert.ok(par.trend < 0); assert.ok(abc.trend > 0)
  const loss = insight.feedback.find(f => f.id === 'loss-par')
  assert.ok(loss && loss.action.includes('paragraf'))
  assert.ok(insight.feedback.some(f => f.id === 'weak-abc'))
  assert.ok(insight.feedback.some(f => f.id === 'strong' && f.text.includes('Çeviri')))
  assert.equal(insight.showBlanks, false)
})

test('blanks only surface for AGS exams that actually have blanks', () => {
  const types = [type('ags', 'eb', 'Eğitim Bilimleri', 30, 0)]
  const results = [result('ags', 'a1', '2026-10-01'), result('ags', 'a2', '2026-10-02')]
  const withBlanks = buildExamInsights({ exam: ags, types, results, details: [answer('a1', 'eb', 20, 4), answer('a2', 'eb', 22, 4)] })
  assert.equal(withBlanks.showBlanks, true)
  assert.equal(withBlanks.topics[0].avgBlank, 5)
  assert.equal(withBlanks.metric, 'net')
  assert.ok(withBlanks.feedback.some(f => f.id === 'blank-eb'))
  const full = buildExamInsights({ exam: ags, types, results, details: [answer('a1', 'eb', 26, 4), answer('a2', 'eb', 25, 5)] })
  assert.equal(full.showBlanks, false)
})

test('missing records stay gaps and helpers behave', () => {
  const insight = buildExamInsights({ exam: yds, types: ydsTypes, results: ydsResults, details: ydsAnswers.filter(a => !(a.result_id === 'r2' && a.question_type_id === 'cev')), window: 'all' })
  assert.equal(insight.topics.find(t => t.id === 'cev').cells[1], null)
  assert.equal(slope([1]), null); assert.equal(slope([1, 2, 3]), 1)
  assert.match(topicAdvice('Bilinmeyen'), /soru seti/)
  assert.equal(buildExamInsights({ exam: undefined, types: [], results: [], details: [] }).rows.length, 0)
})

import { resourceTag } from '../src/lib/dayPlanPreview.ts'
test('resource tags drop the subject name and generic video notes', () => {
  const eb = 'Eğitim Bilimleri ve Türk Milli Eğitim Sistemi'
  assert.equal(resourceTag('Eğitim Bilimleri ve Türk Milli Eğitim Sistemi Video Ders Notları', eb), null)
  assert.equal(resourceTag('Mevlüt Gündüz Soru', eb), 'Mevlüt Gündüz Soru')
  assert.equal(resourceTag('Tarih Video Ders Notları', 'Tarih'), null)
  assert.equal(resourceTag('Yediiklim Temel Matematik', 'Sayısal Yetenek'), 'Yediiklim Temel Matematik')
  assert.equal(resourceTag('MEB-AGS Tarih', 'Tarih'), null)
  assert.equal(resourceTag(null, 'Tarih'), null)
})
