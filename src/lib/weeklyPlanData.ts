import { supabase } from './supabase'
import type { PlannerContext, WeeklyPlanJson } from './weeklyPlanner'

export interface ImportIssue { path: string; message: string }
export interface ImportVideoRow { index: number; date: string; subject: string; resource: string; count: number; resource_id: string | null }
export interface ImportQuestionRow { index: number; date: string; period: 'day' | 'week'; subject: string; target: number; topic: string | null; source: string | null; resource_id: string | null }
export interface ImportResourceRow { index: number | null; subject: string; name: string; type: string; action: 'create' | 'update'; total_questions?: number | null; total_videos?: number | null }
export interface ImportSummary {
  week_start: string; mode: 'add' | 'replace'; origin: 'json' | 'suggested'; dry_run: boolean; ok: boolean
  errors: ImportIssue[]; warnings: ImportIssue[]
  resources: ImportResourceRow[]; videos: ImportVideoRow[]; questions: ImportQuestionRow[]
  totals: { videos: number; questions: number }
  applied?: { removed_videos: number; archived_questions: number; created_resources: number; updated_resources: number }
  import_id?: string
}
export interface ImportHistoryRow {
  id: string; created_at: string; week_start: string; origin: 'json' | 'suggested'; mode: 'add' | 'replace'
  payload: WeeklyPlanJson; summary: Partial<ImportSummary>
}

export async function readPlannerContext(userId: string, weekStart: string) {
  const { data, error } = await supabase.rpc('weekly_planner_context', { p_user_id: userId, p_week_start: weekStart })
  if (error) throw error
  return data as PlannerContext
}

export async function runImport(userId: string, payload: WeeklyPlanJson, mode: 'add' | 'replace', origin: 'json' | 'suggested', dryRun: boolean) {
  const { data, error } = await supabase.rpc('import_weekly_plan', {
    p_user_id: userId, p_payload: payload, p_mode: mode, p_origin: origin, p_dry_run: dryRun,
  })
  if (error) throw error
  if (!dryRun && (data as ImportSummary)?.ok) {
    window.dispatchEvent(new Event('question-data-changed'))
    window.dispatchEvent(new Event('study-session-saved'))
  }
  return data as ImportSummary
}

export async function readImportHistory(userId: string) {
  const { data, error } = await supabase.from('weekly_plan_imports')
    .select('id,created_at,week_start,origin,mode,payload,summary').eq('user_id', userId)
    .order('created_at', { ascending: false }).limit(10)
  if (error) throw error
  return (data || []) as ImportHistoryRow[]
}

export async function readPlannerPrompt(adminId: string) {
  const { data, error } = await supabase.from('weekly_planner_settings').select('prompt').eq('admin_id', adminId).maybeSingle()
  if (error) throw error
  return (data?.prompt as string | null) ?? null
}

export async function savePlannerPrompt(adminId: string, prompt: string | null) {
  const { error } = await supabase.from('weekly_planner_settings')
    .upsert({ admin_id: adminId, prompt, updated_at: new Date().toISOString() }, { onConflict: 'admin_id' })
  if (error) throw error
}

export async function updateQuestionSource(resourceId: string, change: { status?: 'active' | 'finished'; total?: number; order?: number; alreadySolved?: number }) {
  const { error } = await supabase.rpc('update_question_source', {
    p_resource_id: resourceId, p_status: change.status ?? null, p_total: change.total ?? null,
    p_order: change.order ?? null, p_already_solved: change.alreadySolved ?? null,
  })
  if (error) throw error
  window.dispatchEvent(new Event('question-data-changed'))
}

export function weeklyPlanError(error: unknown) {
  const e = (error || {}) as { code?: string; message?: string; details?: string }
  if (['42P01', '42883', 'PGRST202', 'PGRST205'].includes(e.code || '')) return 'Haftalık plan için Supabase’de supabase/migrations/weekly_plan_import.sql dosyasını çalıştırın.'
  if (e.code === '42501' || e.message === 'Access denied') return 'Bu bölüm yalnızca admin hesabında kullanılabilir.'
  if (e.message === 'WEEKLY_PLAN_WEEK') return '"week_start" geçerli bir tarih olmalı (YYYY-AA-GG).'
  if (e.message === 'WEEKLY_PLAN_TOO_LARGE') return 'Plan çok büyük (en fazla 300 video, 300 soru, 100 kaynak satırı).'
  if (e.message === 'WEEKLY_PLAN_INVALID') return `JSON yapısı geçersiz${e.details ? `: ${e.details}` : ''}.`
  if (e.message === 'WEEKLY_PLAN_USER') return 'Kişi bulunamadı.'
  if (e.message === 'QUESTION_PLAN_NOTE_LOCKED') return 'Çözüm kaydı olan bir soru hedefinin konusu değiştirilemez; farklı bir konu adı kullanın.'
  return e.message || 'İşlem tamamlanamadı. Lütfen tekrar deneyin.'
}
