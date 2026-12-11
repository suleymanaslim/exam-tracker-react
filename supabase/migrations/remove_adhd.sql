-- DEHB modu kaldırıldı: tabloları ve fonksiyonları kalıcı olarak siler.
-- Bu dosya bir kez çalıştırılır; geri alınamaz.
DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname IN (
      'set_adhd_task_topic_done', 'adhd_normal_name', 'add_adhd_extra_task', 'change_adhd_task_topic',
      'record_adhd_task_study', 'advance_adhd_topics', 'pull_adhd_task_forward')
  LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS %s CASCADE', f.sig);
  END LOOP;
END $$;
DROP TABLE IF EXISTS public.adhd_task_sessions, public.adhd_daily_tasks, public.adhd_question_items, public.adhd_plan_sets, public.adhd_mode_settings CASCADE;
