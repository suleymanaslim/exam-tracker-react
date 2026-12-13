import type { SupabaseClient } from '@supabase/supabase-js'
import type { VideoWatchState } from './videoWatch'

export type VideoPlanRow = VideoWatchState & { user_id?: string; resource_id: string; sort_order?: number }
/** Only what a watched total needs, for rows outside the loaded weeks. */
export type VideoHistoryRow = Pick<VideoWatchState, 'id' | 'video_count' | 'watched_count' | 'watch_parts_total' | 'watch_parts_done'> & { resource_id: string }

export const VIDEO_PLAN_COLUMNS = 'id,user_id,resource_id,date,video_count,watched_count,is_completed,sort_order,watch_parts_total,watch_parts_done,completion_week,planned_date'
const HISTORY_COLUMNS = 'id,resource_id,video_count,watched_count,watch_parts_total,watch_parts_done'
const PAGE = 500

/** PostgREST filters: an `or` group and an optional `date < value`. */
interface Filter { or: string; dateBefore?: string }

/** Reads every matching row, beyond the default server row limit. */
async function readAll<T>(client: SupabaseClient, userId: string, columns: string, filter: Filter) {
  const rows: T[] = []
  for (let start = 0; ; start += PAGE) {
    let query = client.from('video_plan_items').select(columns).eq('user_id', userId).or(filter.or)
    if (filter.dateBefore) query = query.lt('date', filter.dateBefore)
    const { data, error } = await query.order('id').range(start, start + PAGE - 1)
    if (error) throw error
    rows.push(...((data || []) as T[]))
    if (!data || data.length < PAGE) return rows
  }
}

/**
 * Rows the plan screen works with from `from` on: planned on or after it, completion records shown
 * on or after it, and older split videos that are still part-watched ("Kaldığın yerden").
 * With `until`, only rows of the range [from, until) are read: used when the user goes back a week.
 */
export async function fetchVideoPlanItems(client: SupabaseClient, userId: string, from: string, until?: string) {
  const range = (column: string) => until ? `and(${column}.gte.${from},${column}.lt.${until})` : `${column}.gte.${from}`
  const pending = until ? '' : ',and(completion_week.is.null,video_count.eq.1,watch_parts_total.gt.1,watch_parts_done.gt.0)'
  return readAll<VideoPlanRow>(client, userId, VIDEO_PLAN_COLUMNS, { or: `${range('date')},${range('completion_week')}${pending}` })
}

/** Small rows for everything before `before`, so per-course watched totals stay complete. */
export async function fetchVideoHistory(client: SupabaseClient, userId: string, before: string) {
  return readAll<VideoHistoryRow>(client, userId, HISTORY_COLUMNS, { or: `completion_week.is.null,completion_week.lt.${before}`, dateBefore: before })
}
