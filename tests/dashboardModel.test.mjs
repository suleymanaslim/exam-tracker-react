import test from 'node:test'
import assert from 'node:assert/strict'
import { allocateStudied } from '../src/components/dashboard/model.ts'

test('bugün çalışılan süre görevlere ders bazında dağıtılır', () => {
  const items = [
    { subject_id: 'geo', planned_minutes: 90 },
    { subject_id: 'edu', planned_minutes: 0 },
    { subject_id: 'math', planned_minutes: 45 },
  ]
  // Süre tahmini olmayan görev de çalışılan süreyi gösterir; plandan fazlası dersin son görevine yazılır.
  assert.deepEqual(allocateStudied(items, { geo: 37, edu: 29, math: 83 }), [37, 29, 83])
  assert.deepEqual(allocateStudied([{ subject_id: 'a', planned_minutes: 30 }, { subject_id: 'a', planned_minutes: 30 }], { a: 75 }), [30, 45])
  assert.deepEqual(allocateStudied(items, {}), [0, 0, 0])
})
