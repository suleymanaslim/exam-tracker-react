import test from 'node:test'
import assert from 'node:assert/strict'
import { buildDayPlanPreview, dayPlanTitle, shiftDayKey, MAX_DAY_OFFSET } from '../src/lib/dayPlanPreview.ts'

test('gün başlığı ve tarih kaydırma', () => {
  assert.equal(dayPlanTitle(0, ''), 'Bugünün planı')
  assert.equal(dayPlanTitle(1, '2026-12-07'), 'Yarının planı')
  assert.match(dayPlanTitle(2, '2026-12-08'), /8 Aralık.*Salı planı/)
  assert.equal(shiftDayKey('2026-12-06', 1), '2026-12-07')
  assert.equal(shiftDayKey('2026-12-31', 1), '2027-01-01')
  assert.equal(MAX_DAY_OFFSET, 6)
})

test('ileri gün önizlemesi video, haftalık ve soru görevlerini gösterir', () => {
  const preview = buildDayPlanPreview(
    [{ id: 'v1', video_count: 3, resources: { name: 'MEB AGS Tarih Video Ders Notları', avg_video_duration: 30, subjects: { name: 'Tarih' } } }],
    [{ id: 'p1', subject_id: 's1', title: null, planned_minutes: 45 }],
    [{ id: 'q1', period: 'day', note: 'Kuruluş', target_questions: 40, subjects: { name: 'Tarih' }, resources: { name: 'Tarih Soru Bankası' } },
     { id: 'q2', period: 'week', note: null, target_questions: 150, subjects: null, resources: null }],
    new Map([['s1', 'Mevzuat Bilgisi']]))
  assert.deepEqual(preview.videos[0], { id: 'vpi_v1', kind: 'video', name: 'Tarih', tag: null, detail: '3 video · ≈1 sa 30 dk' })
  assert.deepEqual(preview.weekly[0], { id: 'p1', kind: 'study', name: 'Mevzuat Bilgisi', detail: '45 dk plan' })
  assert.equal(preview.questions[0].detail, 'Kuruluş · Tarih Soru Bankası · 40 soru')
  assert.equal(preview.questions[1].detail, '150 soru · Haftalık')
  assert.equal(preview.questions[1].name, 'Ders kaldırıldı')
  assert.equal(preview.plannedMinutes, 135)
})

test('kaynak etiketi ders adını yalnızca tam kelime olarak atar', async () => {
  const { resourceTag } = await import('../src/lib/dayPlanPreview.ts')
  assert.equal(resourceTag('Coğrafyanın Kodları', 'Coğrafya'), 'Coğrafyanın Kodları')
  assert.equal(resourceTag('Coğrafya Soru Bankası', 'Coğrafya'), 'Soru Bankası')
  assert.equal(resourceTag('Tarihin Tarih Videoları', 'Tarih'), 'Tarihin Videoları')
})
