import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const alice = id(1), admin = id(2), bob = id(3)
const ags = id(10), yds = id(11)
const tarih = id(20), mevzuat = id(21), ydsGenel = id(22), tarihYds = id(23)
const tarihVideo = id(30), tarihBank = id(31), mevzuatVideo = id(32)

const bootstrap = `
CREATE ROLE anon; CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
CREATE TABLE public.profiles(id uuid PRIMARY KEY, role text NOT NULL);
CREATE TABLE public.exams(id uuid PRIMARY KEY, user_id uuid NOT NULL, name text, exam_date date);
CREATE TABLE public.subjects(id uuid PRIMARY KEY, user_id uuid NOT NULL, exam_id uuid, name text);
CREATE TABLE public.resources(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, subject_id uuid REFERENCES public.subjects,
  name text, resource_type text, total_videos integer DEFAULT 0, avg_video_duration integer DEFAULT 0);
CREATE TABLE public.video_plan_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, resource_id uuid REFERENCES public.resources,
  date date NOT NULL, video_count integer DEFAULT 1, watched_count integer DEFAULT 0, is_completed boolean DEFAULT false, sort_order integer DEFAULT 0,
  watch_parts_total integer NOT NULL DEFAULT 1, watch_parts_done integer NOT NULL DEFAULT 0, completion_week date, planned_date date);
CREATE TABLE public.study_sessions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, subject_id uuid, resource_id uuid, session_type text,
  started_at timestamptz, ended_at timestamptz, duration_minutes numeric(12,6));
GRANT SELECT ON public.profiles, public.subjects, public.resources, public.video_plan_items, public.study_sessions TO authenticated;
INSERT INTO auth.users VALUES ('${alice}'), ('${admin}'), ('${bob}');
INSERT INTO public.profiles VALUES ('${alice}', 'user'), ('${admin}', 'admin'), ('${bob}', 'user');
INSERT INTO public.exams VALUES ('${ags}', '${alice}', 'MEB-AGS', '2027-07-12'), ('${yds}', '${alice}', 'YDS', NULL);
INSERT INTO public.subjects VALUES ('${tarih}', '${alice}', '${ags}', 'Tarih'), ('${mevzuat}', '${alice}', '${ags}', 'Mevzuat Bilgisi'),
  ('${ydsGenel}', '${alice}', '${yds}', 'YDS/YÖKDİL Genel'), ('${tarihYds}', '${alice}', '${yds}', 'Tarih');
INSERT INTO public.resources(id, user_id, subject_id, name, resource_type, total_videos, avg_video_duration) VALUES
  ('${tarihVideo}', '${alice}', '${tarih}', 'MEB AGS Tarih Video Ders Notları', 'video_ders', 40, 30),
  ('${tarihBank}', '${alice}', '${tarih}', 'MEB AGS Tarih Soru Bankası Çözümlü', 'soru_bankasi', 0, 0),
  ('${mevzuatVideo}', '${alice}', '${mevzuat}', 'Mevzuat Video', 'video_ders', 20, 25);
-- Geçen hafta (2026-11-30): 6 videonun 4'ü izlendi; bir parçalı video tamamlandı.
INSERT INTO public.video_plan_items(user_id, resource_id, date, video_count, watched_count, is_completed) VALUES
  ('${alice}', '${tarihVideo}', '2026-11-30', 3, 3, true), ('${alice}', '${tarihVideo}', '2026-12-02', 3, 1, false);
INSERT INTO public.video_plan_items(user_id, resource_id, date, video_count, watch_parts_total, watch_parts_done) VALUES
  ('${alice}', '${mevzuatVideo}', '2026-12-01', 1, 2, 2);
-- 3 çalışılan gün: 120 + 180 + 240 dakika.
INSERT INTO public.study_sessions(user_id, subject_id, started_at, duration_minutes) VALUES
  ('${alice}', '${tarih}', '2026-11-30T09:00:00+03', 120), ('${alice}', '${tarih}', '2026-12-01T09:00:00+03', 100),
  ('${alice}', '${mevzuat}', '2026-12-01T14:00:00+03', 80), ('${alice}', '${mevzuat}', '2026-12-03T09:00:00+03', 240);
`

async function setup() {
  const db = new PGlite()
  await db.exec(bootstrap)
  await db.exec(await readFile(new URL('../supabase/migrations/question_plans.sql', import.meta.url), 'utf8'))
  const migration = await readFile(new URL('../supabase/migrations/weekly_plan_import.sql', import.meta.url), 'utf8')
  await db.exec(migration)
  await db.exec(migration) // tekrar çalıştırmak güvenli olmalı
  const as = async uid => { await db.exec('RESET ROLE'); await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [uid]); await db.exec('SET ROLE authenticated') }
  const run = async (payload, mode = 'add', dry = true) =>
    (await db.query('SELECT public.import_weekly_plan($1, $2::jsonb, $3, $4, $5) AS r', [alice, JSON.stringify(payload), mode, 'json', dry])).rows[0].r
  const one = async (sql, args = []) => (await db.query(sql, args)).rows[0]
  return { db, as, run, one }
}

const plan = {
  format: 'examtracker.weekly-plan', version: 1, week_start: '2026-12-07',
  resources: [{ subject: 'TARİH', exam: 'AGS', name: 'MEB AGS Tarih Soru Bankası Çözümlü', type: 'soru_bankasi', total_questions: 100 },
    { subject: 'Mevzuat Bilgisi', name: 'Mevzuat Test Kitabı', type: 'soru_bankasi', total_questions: 300 }],
  videos: [{ date: '2026-12-07', subject: 'Tarih', exam: 'AGS', resource: 'meb ags tarih video ders notları', count: 3 },
    { date: '2026-12-08', subject: 'Mevzuat Bilgisi', count: 2 }],
  questions: [{ date: '2026-12-08', subject: 'Tarih', exam: 'AGS', target: 40, source: 'MEB AGS Tarih Soru Bankası Çözümlü', topic: 'Kuruluş' },
    { date: '2026-12-09', subject: 'Mevzuat Bilgisi', target: 30, source: 'Mevzuat Test Kitabı' },
    { period: 'week', subject: 'YDS/YÖKDİL Genel', target: 120, topic: 'Deneme' }],
}

test('haftalık plan içe aktarma: yalnızca admin, önizleme yazmaz, eşleştirme ve kayıt', async () => {
  const { db, as, run, one } = await setup()
  try {
    await as(alice)
    await assert.rejects(run(plan), /Access denied/)
    await assert.rejects(db.query("SELECT public.weekly_planner_context($1, '2026-12-07')", [alice]), /Access denied/)

    await as(admin)
    const preview = await run(plan)
    assert.equal(preview.ok, true, JSON.stringify(preview.errors))
    assert.equal(preview.totals.videos, 5)
    assert.equal(preview.totals.questions, 190)
    assert.equal(preview.resources.find(r => r.name === 'Mevzuat Test Kitabı').action, 'create')
    assert.equal((await one('SELECT count(*)::int n FROM public.video_plan_items')).n, 3, 'önizleme yazmamalı')

    // "Tarih" iki sınavda var: exam yazılmazsa hata.
    const ambiguous = await run({ ...plan, videos: [{ date: '2026-12-07', subject: 'Tarih', count: 1 }], questions: [], resources: [] })
    assert.equal(ambiguous.ok, false)
    assert.match(ambiguous.errors[0].message, /birden fazla sınavda/)
    const outside = await run({ ...plan, videos: [{ date: '2026-12-20', subject: 'Mevzuat Bilgisi', count: 1 }] })
    assert.equal(outside.ok, false)
    const dup = await run({ ...plan, questions: [plan.questions[0], { ...plan.questions[0], target: 5 }] })
    assert.match(dup.errors.at(-1).message, /iki kez/)
    // Hatalı planı yazmaya çalışmak da hiçbir şey yazmaz.
    await run({ ...plan, videos: [{ date: '2026-12-20', subject: 'Mevzuat Bilgisi', count: 1 }] }, 'add', false)
    assert.equal((await one('SELECT count(*)::int n FROM public.video_plan_items')).n, 3)

    const applied = await run(plan, 'add', false)
    assert.equal(applied.ok, true)
    assert.ok(applied.import_id)
    assert.equal(applied.applied.created_resources, 1)
    assert.equal((await one("SELECT count(*)::int n FROM public.video_plan_items WHERE date >= '2026-12-07'")).n, 2)
    assert.equal((await one(`SELECT total_questions FROM public.resources WHERE id='${tarihBank}'`)).total_questions, 100)
    const q = await one(`SELECT resource_id, note, target_questions FROM public.question_plans WHERE subject_id='${tarih}'`)
    assert.equal(q.resource_id, tarihBank)
    assert.equal(q.note, 'Kuruluş')
    const week = await one(`SELECT date::text, period FROM public.question_plans WHERE subject_id='${ydsGenel}'`)
    assert.deepEqual(week, { date: '2026-12-07', period: 'week' })
    assert.equal((await one('SELECT count(*)::int n FROM public.weekly_plan_imports')).n, 1)

    // Çözülen soru kaynağın kalanından düşer.
    const planId = (await one(`SELECT id FROM public.question_plans WHERE subject_id='${tarih}'`)).id
    await db.query('SELECT public.add_solved_questions($1, $2, 40)', [id(99), planId])
    const ctx = (await one("SELECT public.weekly_planner_context($1, '2026-12-14') AS c", [alice])).c
    const bank = ctx.question_sources.find(s => s.id === tarihBank)
    assert.equal(bank.solved, 40)
    assert.equal(bank.remaining, 60)
    assert.equal(ctx.last_week.questions.find(x => x.subject_id === tarih).solved, 40)

    // Değiştir modu yalnızca dokunulmamış kayıtları kaldırır.
    const replaced = await run({ week_start: '2026-12-07', videos: [{ date: '2026-12-10', subject: 'Mevzuat Bilgisi', count: 1 }] }, 'replace', false)
    assert.equal(replaced.applied.removed_videos, 2)
    assert.equal(replaced.applied.archived_questions, 2, 'çözüm kaydı olan Tarih hedefi korunur')
    assert.equal((await one(`SELECT archived_at FROM public.question_plans WHERE id='${planId}'`)).archived_at, null)
  } finally { await db.close() }
})

test('planlayıcı bağlamı çalışılan günlerin ortalamasını ve kalan videoları hesaplar', async () => {
  const { db, as, one } = await setup()
  try {
    await as(admin)
    const ctx = (await one("SELECT public.weekly_planner_context($1, '2026-12-07') AS c", [alice])).c
    assert.equal(ctx.study.days_studied, 3)
    assert.equal(Number(ctx.study.avg_minutes_per_studied_day), 180)
    const tv = ctx.video_resources.find(r => r.id === tarihVideo)
    assert.equal(tv.watched, 4)
    assert.equal(tv.remaining, 36)
    assert.equal(tv.backlog, 2)
    const mv = ctx.video_resources.find(r => r.id === mevzuatVideo)
    assert.equal(mv.watched, 1, 'tamamlanan parçalı video 1 sayılır')
    assert.deepEqual(ctx.last_week.videos.find(v => v.subject_id === tarih), { subject_id: tarih, planned: 6, watched: 4 })
    assert.equal(ctx.subjects.find(s => s.id === tarih).exam_date, '2027-07-12')
  } finally { await db.close() }
})
