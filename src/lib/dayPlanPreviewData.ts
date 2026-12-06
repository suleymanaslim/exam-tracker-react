import { supabase } from './supabase'
import { localDayKey, mondayOf } from './statsPeriod'
import { findWeeklyPlans } from './weeklyPlanDates'
import { buildDayPlanPreview } from './dayPlanPreview'
import type { DayPlanPreview, QuestionRow, StudyRow, VideoRow } from './dayPlanPreview'

export async function fetchDayPlanPreview(userId: string, dayKey: string, subjectNames: Map<string, string>): Promise<DayPlanPreview> {
  const day = new Date(`${dayKey}T12:00:00`)
  const dayOfWeek = day.getDay() === 0 ? 7 : day.getDay()
  const monday = localDayKey(mondayOf(day))
  const [weekly, videos, questions] = await Promise.all([
    findWeeklyPlans(supabase, userId, day),
    supabase.from('video_plan_items').select('id,video_count,sort_order,resources(name,avg_video_duration,subjects(name))')
      .eq('user_id', userId).eq('date', dayKey).order('sort_order'),
    supabase.from('question_plans').select('id,period,note,target_questions,date,subjects(name),resources(name)')
      .eq('user_id', userId).is('archived_at', null).gt('target_questions', 0)
      .or(`and(period.eq.day,date.eq.${dayKey}),and(period.eq.week,date.eq.${monday})`).order('period').order('created_at'),
  ])
  if (videos.error) throw videos.error
  if (questions.error) throw questions.error
  let studies: StudyRow[] = []
  if (weekly.data?.length) {
    const { data, error } = await supabase.from('plan_items').select('id,subject_id,title,planned_minutes')
      .in('weekly_plan_id', weekly.data.map(plan => plan.id)).eq('day_of_week', dayOfWeek).order('sort_order')
    if (error) throw error
    studies = (data || []) as StudyRow[]
  }
  return buildDayPlanPreview((videos.data || []) as unknown as VideoRow[], studies, (questions.data || []) as unknown as QuestionRow[], subjectNames)
}
