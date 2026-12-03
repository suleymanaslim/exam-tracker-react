-- Haftalık plan içe aktarma (yalnızca admin).
-- Supabase SQL Editor'de bu dosyanın tamamını bir kez çalıştırın; tekrar çalıştırmak güvenlidir.
-- Önce question_plans.sql ve video_watch_parts.sql uygulanmış olmalıdır.
-- Mevcut videolar, soru hedefleri, çözümler ve çalışma süreleri silinmez.
BEGIN;

-- Soru kaynakları (soru bankası, deneme, test kitabı) mevcut resources tablosunda tutulur.
-- Bir kaynak bitince sıradaki (question_order) aktif kaynağa geçilir.
ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS total_questions integer
  CHECK (total_questions IS NULL OR total_questions BETWEEN 0 AND 1000000);
ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS questions_already_solved integer NOT NULL DEFAULT 0
  CHECK (questions_already_solved BETWEEN 0 AND 1000000);
ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS question_status text NOT NULL DEFAULT 'active'
  CHECK (question_status IN ('active', 'finished'));
ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS question_order integer NOT NULL DEFAULT 0;

-- Hangi JSON'un ne zaman, kime, hangi sonuçla yüklendiği saklanır.
CREATE TABLE IF NOT EXISTS public.weekly_plan_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  origin text NOT NULL CHECK (origin IN ('json', 'suggested')),
  mode text NOT NULL CHECK (mode IN ('add', 'replace')),
  payload jsonb NOT NULL,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS weekly_plan_imports_user_week ON public.weekly_plan_imports(user_id, week_start DESC, created_at DESC);

-- Admin'in sitede sakladığı haftalık plan promptu.
CREATE TABLE IF NOT EXISTS public.weekly_planner_settings (
  admin_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  prompt text CHECK (char_length(prompt) <= 20000),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.weekly_plan_is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
$$;
REVOKE ALL ON FUNCTION public.weekly_plan_is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.weekly_plan_is_admin() TO authenticated;

ALTER TABLE public.weekly_plan_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_planner_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read weekly plan imports" ON public.weekly_plan_imports;
CREATE POLICY "Admins read weekly plan imports" ON public.weekly_plan_imports
  FOR SELECT TO authenticated USING ((SELECT public.weekly_plan_is_admin()));
DROP POLICY IF EXISTS "Admins manage own planner settings" ON public.weekly_planner_settings;
CREATE POLICY "Admins manage own planner settings" ON public.weekly_planner_settings
  FOR ALL TO authenticated
  USING (admin_id = (SELECT auth.uid()) AND (SELECT public.weekly_plan_is_admin()))
  WITH CHECK (admin_id = (SELECT auth.uid()) AND (SELECT public.weekly_plan_is_admin()));
REVOKE ALL ON public.weekly_plan_imports FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.weekly_planner_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.weekly_plan_imports TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weekly_planner_settings TO authenticated;

-- Türkçe büyük/küçük harf ve boşluk farklarını yok sayan ad karşılaştırması.
CREATE OR REPLACE FUNCTION public.weekly_plan_norm(p text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT lower(translate(regexp_replace(btrim(COALESCE(p, '')), '\s+', ' ', 'g'), 'İIıÇĞÖŞÜ', 'iiiçğöşü'))
$$;
CREATE OR REPLACE FUNCTION public.weekly_plan_exam_norm(p text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT upper(regexp_replace(btrim(COALESCE(p, '')), '^(MEB[- ]|E-)', '', 'i'))
$$;

-- Bir plan kaydında izlenmiş video sayısı (parçalı videolar tamamlanınca 1 sayılır).
CREATE OR REPLACE FUNCTION public.weekly_plan_watched(v jsonb)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN COALESCE((v->>'video_count')::int, 1) = 1 AND COALESCE((v->>'watch_parts_total')::int, 1) > 1
      THEN CASE WHEN (v->>'watch_parts_done')::int = (v->>'watch_parts_total')::int THEN 1 ELSE 0 END
    WHEN COALESCE((v->>'is_completed')::boolean, false) THEN GREATEST(COALESCE((v->>'watched_count')::int, 0), COALESCE((v->>'video_count')::int, 0))
    ELSE COALESCE((v->>'watched_count')::int, 0)
  END
$$;

CREATE OR REPLACE FUNCTION public.weekly_plan_subject_candidates(p_user_id uuid, p_subject text, p_exam text)
RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(array_agg(s.id ORDER BY s.id), '{}') FROM public.subjects s
  LEFT JOIN public.exams e ON e.id = s.exam_id
  WHERE s.user_id = p_user_id
    AND public.weekly_plan_norm(s.name) = public.weekly_plan_norm(p_subject)
    AND (NULLIF(btrim(p_exam), '') IS NULL OR public.weekly_plan_exam_norm(e.name) = public.weekly_plan_exam_norm(p_exam))
$$;
REVOKE ALL ON FUNCTION public.weekly_plan_subject_candidates(uuid, text, text) FROM PUBLIC, anon, authenticated;

-- Planlayıcı bağlamı: çalışma süreleri, kalan videolar, kalan sorular, geçen haftanın sonucu.
CREATE OR REPLACE FUNCTION public.weekly_planner_context(p_user_id uuid, p_week_start date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ws date := date_trunc('week', p_week_start::timestamp)::date;
  result jsonb;
BEGIN
  IF NOT public.weekly_plan_is_admin() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501'; END IF;
  IF p_user_id IS NULL OR p_week_start IS NULL THEN RAISE EXCEPTION 'Invalid planner context' USING ERRCODE = '22023'; END IF;

  WITH days AS (
    SELECT (s.started_at AT TIME ZONE 'Europe/Istanbul')::date AS day, sum(s.duration_minutes)::numeric AS minutes
    FROM public.study_sessions s
    WHERE s.user_id = p_user_id AND s.duration_minutes > 0
      AND (s.started_at AT TIME ZONE 'Europe/Istanbul')::date >= ws - 28
      AND (s.started_at AT TIME ZONE 'Europe/Istanbul')::date < ws
    GROUP BY 1
  ), subj AS (
    SELECT s.id, s.name, e.name AS exam, to_jsonb(e)->>'exam_date' AS exam_date,
      COALESCE((SELECT round(sum(x.duration_minutes)::numeric, 1) FROM public.study_sessions x WHERE x.user_id = p_user_id AND x.subject_id = s.id
        AND (x.started_at AT TIME ZONE 'Europe/Istanbul')::date >= ws - 28 AND (x.started_at AT TIME ZONE 'Europe/Istanbul')::date < ws), 0) AS minutes_28d,
      (SELECT max((x.started_at AT TIME ZONE 'Europe/Istanbul')::date) FROM public.study_sessions x WHERE x.user_id = p_user_id AND x.subject_id = s.id
        AND (x.started_at AT TIME ZONE 'Europe/Istanbul')::date < ws) AS last_studied
    FROM public.subjects s LEFT JOIN public.exams e ON e.id = s.exam_id
    WHERE s.user_id = p_user_id
  ), items AS (
    SELECT v.resource_id, v.date, COALESCE(v.video_count, 1) AS video_count, public.weekly_plan_watched(to_jsonb(v)) AS watched
    FROM public.video_plan_items v WHERE v.user_id = p_user_id
  ), vres AS (
    SELECT r.id, r.subject_id, r.name, COALESCE(r.total_videos, 0) AS total_videos, NULLIF(COALESCE(r.avg_video_duration, 0), 0) AS avg_minutes,
      COALESCE((SELECT sum(i.watched) FROM items i WHERE i.resource_id = r.id), 0) AS watched,
      COALESCE((SELECT sum(GREATEST(i.video_count - i.watched, 0)) FROM items i WHERE i.resource_id = r.id AND i.date >= ws), 0) AS scheduled_ahead,
      COALESCE((SELECT sum(GREATEST(i.video_count - i.watched, 0)) FROM items i WHERE i.resource_id = r.id AND i.date < ws), 0) AS backlog
    FROM public.resources r
    WHERE r.user_id = p_user_id AND (r.resource_type = 'video_ders' OR COALESCE(r.total_videos, 0) > 0)
  ), solved AS (
    SELECT q.resource_id, sum(x.solved_questions) AS solved
    FROM public.question_session_results x JOIN public.question_plans q ON q.id = x.question_plan_id
    WHERE x.user_id = p_user_id AND x.deleted_at IS NULL AND q.resource_id IS NOT NULL
    GROUP BY q.resource_id
  ), qres AS (
    SELECT r.id, r.subject_id, r.name, r.resource_type AS type, r.total_questions, r.questions_already_solved AS already_solved,
      r.question_status AS status, r.question_order,
      r.questions_already_solved + COALESCE(sv.solved, 0) AS solved
    FROM public.resources r LEFT JOIN solved sv ON sv.resource_id = r.id
    WHERE r.user_id = p_user_id AND (r.total_questions IS NOT NULL OR r.resource_type IN ('soru_bankasi', 'deneme'))
  ), lw_video AS (
    SELECT r.subject_id, sum(i.video_count) AS planned, sum(i.watched) AS watched
    FROM items i JOIN public.resources r ON r.id = i.resource_id
    WHERE i.date >= ws - 7 AND i.date < ws GROUP BY r.subject_id
  ), lw_question AS (
    SELECT q.subject_id, sum(q.target_questions) AS target,
      COALESCE(sum((SELECT sum(x.solved_questions) FROM public.question_session_results x WHERE x.question_plan_id = q.id AND x.deleted_at IS NULL)), 0) AS solved
    FROM public.question_plans q
    WHERE q.user_id = p_user_id AND q.archived_at IS NULL AND q.target_questions > 0 AND q.date >= ws - 7 AND q.date < ws
    GROUP BY q.subject_id
  ), tw_video AS (
    SELECT i.date, r.subject_id, r.name AS resource, sum(i.video_count) AS count
    FROM items i JOIN public.resources r ON r.id = i.resource_id
    WHERE i.date >= ws AND i.date < ws + 7 GROUP BY i.date, r.subject_id, r.name
  ), tw_question AS (
    SELECT q.date, q.period, q.subject_id, q.note, r.name AS resource, q.target_questions AS target
    FROM public.question_plans q LEFT JOIN public.resources r ON r.id = q.resource_id
    WHERE q.user_id = p_user_id AND q.archived_at IS NULL AND q.target_questions > 0 AND q.date >= ws AND q.date < ws + 7
  ), pace AS (
    SELECT COALESCE(sum(s.duration_minutes), 0) AS minutes, COALESCE(sum(x.solved_questions), 0) AS questions
    FROM public.question_session_results x JOIN public.study_sessions s ON s.id = x.session_id
    WHERE x.user_id = p_user_id AND x.deleted_at IS NULL AND s.started_at >= (ws - 60)::timestamptz AND x.solved_questions > 0
  )
  SELECT jsonb_build_object(
    'user_id', p_user_id,
    'week_start', ws,
    'study', jsonb_build_object(
      'window_days', 28,
      'days_studied', (SELECT count(*) FROM days WHERE minutes > 0),
      'total_minutes', COALESCE((SELECT round(sum(minutes), 1) FROM days), 0),
      'avg_minutes_per_studied_day', COALESCE((SELECT round(avg(minutes), 1) FROM days WHERE minutes > 0), 0),
      'per_day', COALESCE((SELECT jsonb_agg(jsonb_build_object('date', day, 'minutes', round(minutes, 1)) ORDER BY day) FROM days), '[]'::jsonb)
    ),
    'subjects', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name, 'exam', exam, 'exam_date', exam_date,
      'minutes_28d', minutes_28d, 'last_studied', last_studied) ORDER BY exam NULLS LAST, name) FROM subj), '[]'::jsonb),
    'video_resources', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'subject_id', subject_id, 'name', name,
      'total_videos', total_videos, 'watched', watched, 'remaining', GREATEST(total_videos - watched, 0),
      'scheduled_ahead', scheduled_ahead, 'backlog', backlog, 'avg_minutes', avg_minutes) ORDER BY name) FROM vres), '[]'::jsonb),
    'question_sources', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'subject_id', subject_id, 'name', name, 'type', type,
      'total_questions', total_questions, 'already_solved', already_solved, 'solved', solved,
      'remaining', CASE WHEN total_questions IS NULL THEN NULL ELSE GREATEST(total_questions - solved, 0) END,
      'status', status, 'order', question_order) ORDER BY subject_id, question_order, name) FROM qres), '[]'::jsonb),
    'last_week', jsonb_build_object(
      'videos', COALESCE((SELECT jsonb_agg(jsonb_build_object('subject_id', subject_id, 'planned', planned, 'watched', watched)) FROM lw_video), '[]'::jsonb),
      'questions', COALESCE((SELECT jsonb_agg(jsonb_build_object('subject_id', subject_id, 'target', target, 'solved', solved)) FROM lw_question), '[]'::jsonb)
    ),
    'this_week', jsonb_build_object(
      'videos', COALESCE((SELECT jsonb_agg(jsonb_build_object('date', date, 'subject_id', subject_id, 'resource', resource, 'count', count) ORDER BY date) FROM tw_video), '[]'::jsonb),
      'questions', COALESCE((SELECT jsonb_agg(jsonb_build_object('date', date, 'period', period, 'subject_id', subject_id, 'topic', note, 'source', resource, 'target', target) ORDER BY date) FROM tw_question), '[]'::jsonb)
    ),
    'question_pace', (SELECT jsonb_build_object('minutes', round(minutes::numeric, 1), 'questions', questions) FROM pace),
    'last_import', (SELECT jsonb_build_object('id', i.id, 'created_at', i.created_at, 'origin', i.origin, 'mode', i.mode, 'week_start', i.week_start, 'summary', i.summary)
      FROM public.weekly_plan_imports i WHERE i.user_id = p_user_id ORDER BY i.created_at DESC LIMIT 1)
  ) INTO result;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.weekly_planner_context(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.weekly_planner_context(uuid, date) TO authenticated;

-- JSON planı doğrular ve (p_dry_run = false ise) tek işlemde yazar.
-- Hata varsa hiçbir şey yazılmaz; yanıt her satırın nasıl eşleştiğini gösterir.
CREATE OR REPLACE FUNCTION public.import_weekly_plan(
  p_user_id uuid, p_payload jsonb, p_mode text DEFAULT 'add', p_origin text DEFAULT 'json', p_dry_run boolean DEFAULT true
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ws date;
  raw_week date;
  item jsonb;
  pos integer;
  cands uuid[];
  subj uuid;
  rid uuid;
  rkey text;
  found_res public.resources%ROWTYPE;
  errors jsonb := '[]'::jsonb;
  warnings jsonb := '[]'::jsonb;
  res_rows jsonb := '{}'::jsonb;   -- key -> {subject_id, name, type, id, action, ...}
  video_rows jsonb := '[]'::jsonb;
  question_rows jsonb := '[]'::jsonb;
  seen_questions text[] := '{}';
  qkey text;
  d date;
  n integer;
  v_type text;
  v_topic text;
  v_period text;
  removed_videos integer := 0;
  archived_questions integer := 0;
  created_resources integer := 0;
  updated_resources integer := 0;
  plan_id uuid;
  next_order integer;
  import_id uuid;
  summary jsonb;
BEGIN
  IF NOT public.weekly_plan_is_admin() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501'; END IF;
  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'WEEKLY_PLAN_USER' USING ERRCODE = '22023';
  END IF;
  IF p_mode IS NULL OR p_mode NOT IN ('add', 'replace') OR p_origin IS NULL OR p_origin NOT IN ('json', 'suggested') THEN
    RAISE EXCEPTION 'WEEKLY_PLAN_MODE' USING ERRCODE = '22023';
  END IF;
  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN RAISE EXCEPTION 'WEEKLY_PLAN_INVALID' USING ERRCODE = '22023'; END IF;
  IF p_payload ? 'format' AND p_payload->>'format' IS DISTINCT FROM 'examtracker.weekly-plan' THEN
    errors := errors || jsonb_build_array(jsonb_build_object('path', 'format', 'message', 'format "examtracker.weekly-plan" olmalı'));
  END IF;
  BEGIN
    raw_week := (p_payload->>'week_start')::date;
  EXCEPTION WHEN others THEN raw_week := NULL;
  END;
  IF raw_week IS NULL THEN
    RAISE EXCEPTION 'WEEKLY_PLAN_WEEK' USING ERRCODE = '22023';
  END IF;
  ws := date_trunc('week', raw_week::timestamp)::date;
  IF ws <> raw_week THEN
    warnings := warnings || jsonb_build_array(jsonb_build_object('path', 'week_start', 'message', format('%s pazartesi değil; hafta %s olarak alındı', raw_week, ws)));
  END IF;
  FOREACH v_type IN ARRAY ARRAY['resources', 'videos', 'questions'] LOOP
    IF p_payload ? v_type AND jsonb_typeof(p_payload->v_type) <> 'array' THEN
      RAISE EXCEPTION 'WEEKLY_PLAN_INVALID' USING ERRCODE = '22023', DETAIL = v_type || ' bir dizi olmalı';
    END IF;
  END LOOP;
  IF jsonb_array_length(COALESCE(p_payload->'videos', '[]')) > 300 OR jsonb_array_length(COALESCE(p_payload->'questions', '[]')) > 300
    OR jsonb_array_length(COALESCE(p_payload->'resources', '[]')) > 100 THEN
    RAISE EXCEPTION 'WEEKLY_PLAN_TOO_LARGE' USING ERRCODE = '22023';
  END IF;

  -- 1) Kaynaklar: yeni soru bankası / test kitabı / video seti tanımı veya güncellemesi.
  pos := 0;
  FOR item IN SELECT value FROM jsonb_array_elements(COALESCE(p_payload->'resources', '[]')) LOOP
    pos := pos + 1;
    IF jsonb_typeof(item) <> 'object' OR NULLIF(btrim(item->>'name'), '') IS NULL OR char_length(item->>'name') > 200 THEN
      errors := errors || jsonb_build_array(jsonb_build_object('path', format('resources[%s]', pos - 1), 'message', 'Kaynak adı gerekli (en fazla 200 karakter)'));
      CONTINUE;
    END IF;
    cands := public.weekly_plan_subject_candidates(p_user_id, item->>'subject', item->>'exam');
    IF cardinality(cands) <> 1 THEN
      errors := errors || jsonb_build_array(jsonb_build_object('path', format('resources[%s]', pos - 1),
        'message', CASE WHEN cardinality(cands) = 0 THEN format('Ders bulunamadı: %s', item->>'subject') ELSE format('Ders birden fazla sınavda var, "exam" yazın: %s', item->>'subject') END));
      CONTINUE;
    END IF;
    subj := cands[1];
    v_type := COALESCE(NULLIF(btrim(item->>'type'), ''), 'soru_bankasi');
    IF v_type NOT IN ('video_ders', 'soru_bankasi', 'deneme', 'kitap', 'diger') THEN
      errors := errors || jsonb_build_array(jsonb_build_object('path', format('resources[%s].type', pos - 1), 'message', 'type: video_ders, soru_bankasi, deneme, kitap veya diger'));
      CONTINUE;
    END IF;
    FOREACH v_topic IN ARRAY ARRAY['total_questions', 'already_solved', 'total_videos', 'avg_video_minutes', 'order'] LOOP
      IF item ? v_topic AND item->v_topic <> 'null'::jsonb AND (jsonb_typeof(item->v_topic) <> 'number' OR item->>v_topic !~ '^[0-9]{1,7}$') THEN
        errors := errors || jsonb_build_array(jsonb_build_object('path', format('resources[%s].%s', pos - 1, v_topic), 'message', 'Pozitif tam sayı olmalı'));
      END IF;
    END LOOP;
    rkey := subj::text || '|' || public.weekly_plan_norm(item->>'name');
    SELECT * INTO found_res FROM public.resources WHERE user_id = p_user_id AND subject_id = subj
      AND public.weekly_plan_norm(name) = public.weekly_plan_norm(item->>'name') ORDER BY id LIMIT 1;
    res_rows := res_rows || jsonb_build_object(rkey, jsonb_build_object(
      'index', pos - 1, 'subject_id', subj, 'subject', item->>'subject', 'name', btrim(item->>'name'), 'type', v_type,
      'id', found_res.id, 'action', CASE WHEN found_res.id IS NULL THEN 'create' ELSE 'update' END,
      'total_questions', item->'total_questions', 'already_solved', item->'already_solved',
      'total_videos', item->'total_videos', 'avg_video_minutes', item->'avg_video_minutes', 'order', item->'order', 'status', item->'status'));
  END LOOP;

  -- 2) Video planı.
  pos := 0;
  FOR item IN SELECT value FROM jsonb_array_elements(COALESCE(p_payload->'videos', '[]')) LOOP
    pos := pos + 1;
    BEGIN d := (item->>'date')::date; EXCEPTION WHEN others THEN d := NULL; END;
    IF jsonb_typeof(item) <> 'object' OR d IS NULL OR d < ws OR d > ws + 6 THEN
      errors := errors || jsonb_build_array(jsonb_build_object('path', format('videos[%s].date', pos - 1), 'message', format('Tarih %s – %s arasında olmalı', ws, ws + 6)));
      CONTINUE;
    END IF;
    IF jsonb_typeof(item->'count') IS DISTINCT FROM 'number' OR item->>'count' !~ '^[0-9]{1,3}$' OR (item->>'count')::int NOT BETWEEN 1 AND 50 THEN
      errors := errors || jsonb_build_array(jsonb_build_object('path', format('videos[%s].count', pos - 1), 'message', 'count 1–50 arası tam sayı olmalı'));
      CONTINUE;
    END IF;
    cands := public.weekly_plan_subject_candidates(p_user_id, item->>'subject', item->>'exam');
    IF cardinality(cands) <> 1 THEN
      errors := errors || jsonb_build_array(jsonb_build_object('path', format('videos[%s].subject', pos - 1),
        'message', CASE WHEN cardinality(cands) = 0 THEN format('Ders bulunamadı: %s', item->>'subject') ELSE format('Ders birden fazla sınavda var, "exam" yazın: %s', item->>'subject') END));
      CONTINUE;
    END IF;
    subj := cands[1];
    rid := NULL; rkey := NULL;
    IF NULLIF(btrim(item->>'resource'), '') IS NOT NULL THEN
      rkey := subj::text || '|' || public.weekly_plan_norm(item->>'resource');
      SELECT id INTO rid FROM public.resources WHERE user_id = p_user_id AND subject_id = subj
        AND public.weekly_plan_norm(name) = public.weekly_plan_norm(item->>'resource') ORDER BY id LIMIT 1;
      IF rid IS NULL AND NOT res_rows ? rkey THEN
        errors := errors || jsonb_build_array(jsonb_build_object('path', format('videos[%s].resource', pos - 1),
          'message', format('Video kaynağı bulunamadı: %s (resources listesinde type "video_ders" ile tanımlayın)', item->>'resource')));
        CONTINUE;
      END IF;
    ELSE
      SELECT array_agg(id ORDER BY id) INTO cands FROM public.resources
        WHERE user_id = p_user_id AND subject_id = subj AND (resource_type = 'video_ders' OR COALESCE(total_videos, 0) > 0);
      IF COALESCE(cardinality(cands), 0) <> 1 THEN
        errors := errors || jsonb_build_array(jsonb_build_object('path', format('videos[%s].resource', pos - 1),
          'message', format('%s için video kaynağının adını yazın (%s video kaynağı var)', item->>'subject', COALESCE(cardinality(cands), 0))));
        CONTINUE;
      END IF;
      rid := cands[1];
    END IF;
    video_rows := video_rows || jsonb_build_array(jsonb_build_object('index', pos - 1, 'date', d, 'subject_id', subj, 'subject', item->>'subject',
      'resource_id', rid, 'resource_key', CASE WHEN rid IS NULL THEN rkey END,
      'resource', COALESCE((SELECT name FROM public.resources WHERE id = rid), item->>'resource'), 'count', (item->>'count')::int));
  END LOOP;

  -- 3) Soru hedefleri (günlük veya haftalık), isteğe bağlı kaynak ile.
  pos := 0;
  FOR item IN SELECT value FROM jsonb_array_elements(COALESCE(p_payload->'questions', '[]')) LOOP
    pos := pos + 1;
    v_period := COALESCE(NULLIF(item->>'period', ''), 'day');
    BEGIN d := (item->>'date')::date; EXCEPTION WHEN others THEN d := NULL; END;
    IF v_period = 'week' AND d IS NULL THEN d := ws; END IF;
    IF jsonb_typeof(item) <> 'object' OR v_period NOT IN ('day', 'week') OR d IS NULL OR d < ws OR d > ws + 6 THEN
      errors := errors || jsonb_build_array(jsonb_build_object('path', format('questions[%s]', pos - 1), 'message', format('period day/week, tarih %s – %s arasında olmalı', ws, ws + 6)));
      CONTINUE;
    END IF;
    IF v_period = 'week' THEN d := ws; END IF;
    IF jsonb_typeof(item->'target') IS DISTINCT FROM 'number' OR item->>'target' !~ '^[0-9]{1,6}$' OR (item->>'target')::int NOT BETWEEN 1 AND 100000 THEN
      errors := errors || jsonb_build_array(jsonb_build_object('path', format('questions[%s].target', pos - 1), 'message', 'target 1–100000 arası tam sayı olmalı'));
      CONTINUE;
    END IF;
    v_topic := NULLIF(btrim(COALESCE(item->>'topic', item->>'note')), '');
    IF char_length(v_topic) > 300 THEN
      errors := errors || jsonb_build_array(jsonb_build_object('path', format('questions[%s].topic', pos - 1), 'message', 'Konu en fazla 300 karakter'));
      CONTINUE;
    END IF;
    cands := public.weekly_plan_subject_candidates(p_user_id, item->>'subject', item->>'exam');
    IF cardinality(cands) <> 1 THEN
      errors := errors || jsonb_build_array(jsonb_build_object('path', format('questions[%s].subject', pos - 1),
        'message', CASE WHEN cardinality(cands) = 0 THEN format('Ders bulunamadı: %s', item->>'subject') ELSE format('Ders birden fazla sınavda var, "exam" yazın: %s', item->>'subject') END));
      CONTINUE;
    END IF;
    subj := cands[1];
    rid := NULL; rkey := NULL;
    IF NULLIF(btrim(item->>'source'), '') IS NOT NULL THEN
      rkey := subj::text || '|' || public.weekly_plan_norm(item->>'source');
      SELECT id INTO rid FROM public.resources WHERE user_id = p_user_id AND subject_id = subj
        AND public.weekly_plan_norm(name) = public.weekly_plan_norm(item->>'source') ORDER BY id LIMIT 1;
      IF rid IS NULL AND NOT res_rows ? rkey THEN
        res_rows := res_rows || jsonb_build_object(rkey, jsonb_build_object('index', NULL, 'subject_id', subj, 'subject', item->>'subject',
          'name', btrim(item->>'source'), 'type', 'soru_bankasi', 'id', NULL, 'action', 'create'));
        warnings := warnings || jsonb_build_array(jsonb_build_object('path', format('questions[%s].source', pos - 1),
          'message', format('"%s" yeni soru kaynağı olarak eklenecek; toplam soru sayısı bilinmiyor', item->>'source')));
      END IF;
    END IF;
    -- Aynı ders + gün + konu hedefi tek kayıttır; çakışmayı sessizce birleştirme.
    qkey := subj::text || '|' || d::text || '|' || v_period || '|' || public.weekly_plan_norm(COALESCE(v_topic, item->>'source'));
    IF qkey = ANY(seen_questions) THEN
      errors := errors || jsonb_build_array(jsonb_build_object('path', format('questions[%s]', pos - 1), 'message', 'Aynı ders, tarih ve konu iki kez yazılmış; konuları ayırın veya hedefleri toplayın'));
      CONTINUE;
    END IF;
    seen_questions := seen_questions || qkey;
    question_rows := question_rows || jsonb_build_array(jsonb_build_object('index', pos - 1, 'date', d, 'period', v_period, 'subject_id', subj, 'subject', item->>'subject',
      'target', (item->>'target')::int, 'topic', v_topic, 'source', NULLIF(btrim(item->>'source'), ''), 'resource_id', rid, 'resource_key', CASE WHEN rid IS NULL THEN rkey END));
  END LOOP;

  IF jsonb_array_length(video_rows) + jsonb_array_length(question_rows) + (SELECT count(*) FROM jsonb_object_keys(res_rows)) = 0
    AND jsonb_array_length(errors) = 0 THEN
    errors := errors || jsonb_build_array(jsonb_build_object('path', '', 'message', 'Planda video, soru veya kaynak yok'));
  END IF;

  summary := jsonb_build_object(
    'week_start', ws, 'mode', p_mode, 'origin', p_origin, 'dry_run', p_dry_run,
    'ok', jsonb_array_length(errors) = 0, 'errors', errors, 'warnings', warnings,
    'resources', COALESCE((SELECT jsonb_agg(value ORDER BY value->>'subject', value->>'name') FROM jsonb_each(res_rows)), '[]'::jsonb),
    'videos', video_rows, 'questions', question_rows,
    'totals', jsonb_build_object(
      'videos', COALESCE((SELECT sum((value->>'count')::int) FROM jsonb_array_elements(video_rows)), 0),
      'questions', COALESCE((SELECT sum((value->>'target')::int) FROM jsonb_array_elements(question_rows)), 0))
  );
  IF p_dry_run OR jsonb_array_length(errors) > 0 THEN RETURN summary; END IF;

  -- Yazma aşaması (tek transaction).
  PERFORM pg_advisory_xact_lock(hashtextextended('weekly-plan:' || p_user_id::text || ':' || ws::text, 0));
  IF p_mode = 'replace' THEN
    -- Yalnızca hiç dokunulmamış (izlenmemiş, çözüm kaydı olmayan) kayıtlar kaldırılır.
    WITH gone AS (
      DELETE FROM public.video_plan_items v
      WHERE v.user_id = p_user_id AND v.date >= ws AND v.date <= ws + 6
        AND public.weekly_plan_watched(to_jsonb(v)) = 0 AND NOT COALESCE((to_jsonb(v)->>'is_completed')::boolean, false)
        AND COALESCE((to_jsonb(v)->>'watch_parts_done')::int, 0) = 0 AND to_jsonb(v)->>'completion_week' IS NULL
      RETURNING 1
    ) SELECT count(*) INTO removed_videos FROM gone;
    WITH gone AS (
      UPDATE public.question_plans q SET archived_at = now()
      WHERE q.user_id = p_user_id AND q.archived_at IS NULL AND q.date >= ws AND q.date <= ws + 6
        AND NOT EXISTS (SELECT 1 FROM public.question_session_results x WHERE x.question_plan_id = q.id AND x.deleted_at IS NULL)
      RETURNING 1
    ) SELECT count(*) INTO archived_questions FROM gone;
  END IF;

  FOR rkey, item IN SELECT key, value FROM jsonb_each(res_rows) LOOP
    IF item->>'id' IS NULL THEN
      INSERT INTO public.resources(user_id, subject_id, name, resource_type, total_videos, avg_video_duration,
        total_questions, questions_already_solved, question_order)
      VALUES (p_user_id, (item->>'subject_id')::uuid, item->>'name', item->>'type',
        COALESCE((item->>'total_videos')::int, 0), COALESCE((item->>'avg_video_minutes')::int, 0),
        (item->>'total_questions')::int, COALESCE((item->>'already_solved')::int, 0),
        COALESCE((item->>'order')::int, (SELECT COALESCE(max(question_order), 0) + 1 FROM public.resources WHERE user_id = p_user_id AND subject_id = (item->>'subject_id')::uuid)))
      RETURNING id INTO rid;
      res_rows := jsonb_set(res_rows, ARRAY[rkey, 'id'], to_jsonb(rid));
      created_resources := created_resources + 1;
    ELSIF item->>'index' IS NOT NULL THEN
      UPDATE public.resources SET
        total_questions = CASE WHEN item ? 'total_questions' AND item->'total_questions' <> 'null'::jsonb THEN (item->>'total_questions')::int ELSE total_questions END,
        questions_already_solved = CASE WHEN item ? 'already_solved' AND item->'already_solved' <> 'null'::jsonb THEN (item->>'already_solved')::int ELSE questions_already_solved END,
        total_videos = CASE WHEN item ? 'total_videos' AND item->'total_videos' <> 'null'::jsonb THEN (item->>'total_videos')::int ELSE total_videos END,
        avg_video_duration = CASE WHEN item ? 'avg_video_minutes' AND item->'avg_video_minutes' <> 'null'::jsonb THEN (item->>'avg_video_minutes')::int ELSE avg_video_duration END,
        question_order = CASE WHEN item ? 'order' AND item->'order' <> 'null'::jsonb THEN (item->>'order')::int ELSE question_order END,
        question_status = CASE WHEN item->>'status' IN ('active', 'finished') THEN item->>'status' ELSE question_status END
      WHERE id = (item->>'id')::uuid AND user_id = p_user_id;
      updated_resources := updated_resources + 1;
    END IF;
  END LOOP;

  FOR item IN SELECT value FROM jsonb_array_elements(video_rows) ORDER BY value->>'date', (value->>'index')::int LOOP
    rid := COALESCE((item->>'resource_id')::uuid, (res_rows->(item->>'resource_key')->>'id')::uuid);
    SELECT COALESCE(max(COALESCE((to_jsonb(v)->>'sort_order')::int, 0)), 0) + 1 INTO next_order
      FROM public.video_plan_items v WHERE v.user_id = p_user_id AND v.date = (item->>'date')::date;
    INSERT INTO public.video_plan_items(user_id, resource_id, date, video_count, sort_order)
    VALUES (p_user_id, rid, (item->>'date')::date, (item->>'count')::int, next_order);
  END LOOP;

  FOR item IN SELECT value FROM jsonb_array_elements(question_rows) ORDER BY value->>'date', (value->>'index')::int LOOP
    rid := COALESCE((item->>'resource_id')::uuid, (res_rows->(item->>'resource_key')->>'id')::uuid);
    plan_id := public.set_question_target_with_note(p_user_id, (item->>'subject_id')::uuid, (item->>'date')::date,
      (item->>'target')::int, COALESCE(item->>'topic', item->>'source'), item->>'period', NULL, NULL);
    IF rid IS NOT NULL THEN
      UPDATE public.question_plans SET resource_id = rid WHERE id = plan_id AND kind = 'extra';
    END IF;
  END LOOP;

  summary := summary || jsonb_build_object('applied', jsonb_build_object(
    'removed_videos', removed_videos, 'archived_questions', archived_questions,
    'created_resources', created_resources, 'updated_resources', updated_resources));
  INSERT INTO public.weekly_plan_imports(admin_id, user_id, week_start, origin, mode, payload, summary)
  VALUES (auth.uid(), p_user_id, ws, p_origin, p_mode, p_payload, summary - 'videos' - 'questions' - 'resources')
  RETURNING id INTO import_id;
  RETURN summary || jsonb_build_object('import_id', import_id);
END;
$$;
REVOKE ALL ON FUNCTION public.import_weekly_plan(uuid, jsonb, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_weekly_plan(uuid, jsonb, text, text, boolean) TO authenticated;

-- Soru kaynağını bitti/aktif yap veya sırasını, toplamını değiştir (admin).
CREATE OR REPLACE FUNCTION public.update_question_source(
  p_resource_id uuid, p_status text DEFAULT NULL, p_total integer DEFAULT NULL, p_order integer DEFAULT NULL, p_already_solved integer DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.weekly_plan_is_admin() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501'; END IF;
  IF (p_status IS NOT NULL AND p_status NOT IN ('active', 'finished')) OR p_total < 0 OR p_total > 1000000
    OR p_already_solved < 0 OR p_already_solved > 1000000 THEN RAISE EXCEPTION 'Invalid question source' USING ERRCODE = '22023'; END IF;
  UPDATE public.resources SET
    question_status = COALESCE(p_status, question_status),
    total_questions = COALESCE(p_total, total_questions),
    question_order = COALESCE(p_order, question_order),
    questions_already_solved = COALESCE(p_already_solved, questions_already_solved)
  WHERE id = p_resource_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Question source not found' USING ERRCODE = '42501'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.update_question_source(uuid, text, integer, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_question_source(uuid, text, integer, integer, integer) TO authenticated;

COMMIT;
