import { supabase } from './supabase'
import { addDays } from './weeklyPlanner'
import type { ReviewData, RvQuestionPlan, RvQuestionResult } from './weeklyReview'

const fail = (table: string, error: { code?: string; message?: string }) => {
  if (table === 'weekly_review_notes' && ['42P01', 'PGRST205'].includes(error.code || '')) return new Error('Günlük yorumlar için Supabase’de supabase/migrations/weekly_review.sql dosyasını çalıştırın.')
  return new Error(`${table} okunamadı (${error.code || error.message || 'bağlantı'}). Tekrar deneyin.`)
}
async function rows<T>(table: string, query: PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>): Promise<T[]> {
  const { data, error } = await query
  if (error) throw fail(table, error)
  return (data || []) as T[]
}

/** Seçilen kişinin bir haftalık tüm kaydı. Saat dilimi farkı için oturumlar bir gün geniş çekilir, gün ataması lib'de yapılır. */
export async function readWeeklyReviewData(userId: string, weekStart: string): Promise<ReviewData> {
  const weekEnd = addDays(weekStart, 6)
  const from = `${addDays(weekStart, -1)}T00:00:00Z`, to = `${addDays(weekEnd, 2)}T00:00:00Z`
  const [exams, subjects, resources, sessions, videos, questionPlans, weekResults, weeklyPlans, notes] = await Promise.all([
    rows<ReviewData['exams'][number]>('exams', supabase.from('exams').select('id,name').eq('user_id', userId)),
    rows<ReviewData['subjects'][number]>('subjects', supabase.from('subjects').select('id,name,exam_id').eq('user_id', userId)),
    rows<ReviewData['resources'][number]>('resources', supabase.from('resources').select('id,subject_id,name,resource_type,avg_video_duration').eq('user_id', userId)),
    rows<ReviewData['sessions'][number]>('study_sessions', supabase.from('study_sessions').select('id,subject_id,resource_id,started_at,duration_minutes,session_type,note')
      .eq('user_id', userId).gte('started_at', from).lt('started_at', to).limit(3000)),
    rows<ReviewData['videos'][number]>('video_plan_items', supabase.from('video_plan_items')
      .select('id,resource_id,date,planned_date,video_count,watched_count,is_completed,watch_parts_total,watch_parts_done,completion_week')
      .eq('user_id', userId).or(`and(date.gte.${weekStart},date.lte.${weekEnd}),and(planned_date.gte.${weekStart},planned_date.lte.${weekEnd})`).limit(2000)),
    rows<RvQuestionPlan>('question_plans', supabase.from('question_plans').select('id,subject_id,resource_id,date,period,target_questions,note,archived_at')
      .eq('user_id', userId).gte('date', weekStart).lte('date', weekEnd).limit(2000)),
    rows<RvQuestionResult>('question_session_results', supabase.from('question_session_results')
      .select('id,question_plan_id,solved_questions,correct_questions,wrong_questions,created_at,deleted_at')
      .eq('user_id', userId).gte('created_at', from).lt('created_at', to).limit(3000)),
    rows<ReviewData['weeklyPlans'][number]>('weekly_plans', supabase.from('weekly_plans').select('id,week_start_date')
      .eq('user_id', userId).gte('week_start_date', addDays(weekStart, -1)).lte('week_start_date', weekEnd)),
    rows<ReviewData['notes'][number]>('weekly_review_notes', supabase.from('weekly_review_notes').select('day,note,updated_at')
      .eq('user_id', userId).gte('day', weekStart).lte('day', weekEnd)),
  ])
  // Haftanın hedeflerine sonradan girilen çözümler ve bu hafta girilip başka haftanın hedefine yazılan çözümler.
  const planIds = questionPlans.map(p => p.id)
  const [planResults, extraPlans, planItems] = await Promise.all([
    planIds.length ? rows<RvQuestionResult>('question_session_results', supabase.from('question_session_results')
      .select('id,question_plan_id,solved_questions,correct_questions,wrong_questions,created_at,deleted_at').in('question_plan_id', planIds).limit(3000)) : Promise.resolve([]),
    (() => {
      const known = new Set(planIds), missing = [...new Set(weekResults.map(r => r.question_plan_id).filter((id): id is string => !!id && !known.has(id)))]
      return missing.length ? rows<RvQuestionPlan>('question_plans', supabase.from('question_plans').select('id,subject_id,resource_id,date,period,target_questions,note,archived_at').in('id', missing)) : Promise.resolve([])
    })(),
    weeklyPlans.length ? rows<ReviewData['planItems'][number]>('plan_items', supabase.from('plan_items').select('id,weekly_plan_id,day_of_week,subject_id,resource_id,title,planned_minutes')
      .in('weekly_plan_id', weeklyPlans.map(p => p.id))) : Promise.resolve([]),
  ])
  const questionResults = [...new Map([...weekResults, ...planResults].map(r => [r.id, r])).values()]
  return { exams, subjects, resources, sessions, videos, questionPlans: [...questionPlans, ...extraPlans], questionResults, weeklyPlans, planItems, notes }
}

/** Gün yorumunu kaydeder; boş yorum silinir. */
export async function saveReviewNote(adminId: string, userId: string, day: string, note: string) {
  const text = note.trim()
  const { error } = text
    ? await supabase.from('weekly_review_notes').upsert({ user_id: userId, day, note: text, admin_id: adminId, updated_at: new Date().toISOString() }, { onConflict: 'user_id,day' })
    : await supabase.from('weekly_review_notes').delete().eq('user_id', userId).eq('day', day)
  if (error) throw fail('weekly_review_notes', error)
}
