import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchVideoHistory, fetchVideoPlanItems, VIDEO_PLAN_COLUMNS } from '../src/lib/videoPlanData.ts'

function fakeClient(pages) {
  const calls = []
  return {
    calls,
    from(table) {
      const call = { table, filters: [] }; calls.push(call)
      const query = {
        select(columns) { call.columns = columns; return query },
        eq(column, value) { call.filters.push(['eq', column, value]); return query },
        or(value) { call.filters.push(['or', value]); return query },
        lt(column, value) { call.filters.push(['lt', column, value]); return query },
        order() { return query },
        range(start, end) { call.range = [start, end]; return Promise.resolve({ data: pages.shift() ?? [], error: null }) },
      }
      return query
    },
  }
}

test('plan rows: visible weeks onward, their completion records and older part-watched videos, with named columns', async () => {
  const client = fakeClient([[{ id: 'a' }]])
  const rows = await fetchVideoPlanItems(client, 'u1', '2026-10-19')
  assert.deepEqual(rows, [{ id: 'a' }])
  assert.equal(client.calls[0].columns, VIDEO_PLAN_COLUMNS)
  assert.ok(!VIDEO_PLAN_COLUMNS.includes('*'))
  assert.deepEqual(client.calls[0].filters, [['eq', 'user_id', 'u1'], ['or', 'date.gte.2026-10-19,completion_week.gte.2026-10-19,and(completion_week.is.null,video_count.eq.1,watch_parts_total.gt.1,watch_parts_done.gt.0)']])
})

test('going back a week reads only that range', async () => {
  const client = fakeClient([[]])
  await fetchVideoPlanItems(client, 'u1', '2026-10-12', '2026-10-19')
  assert.deepEqual(client.calls[0].filters[1], ['or', 'and(date.gte.2026-10-12,date.lt.2026-10-19),and(completion_week.gte.2026-10-12,completion_week.lt.2026-10-19)'])
})

test('history keeps watched totals complete with small rows and pages past the server limit', async () => {
  const full = Array.from({ length: 500 }, (_, index) => ({ id: String(index) }))
  const client = fakeClient([full, [{ id: 'last' }]])
  const rows = await fetchVideoHistory(client, 'u1', '2026-10-19')
  assert.equal(rows.length, 501)
  assert.deepEqual(client.calls.map(call => call.range), [[0, 499], [500, 999]])
  assert.equal(client.calls[0].columns, 'id,resource_id,video_count,watched_count,watch_parts_total,watch_parts_done')
  assert.deepEqual(client.calls[0].filters.slice(1), [['or', 'completion_week.is.null,completion_week.lt.2026-10-19'], ['lt', 'date', '2026-10-19']])
})
