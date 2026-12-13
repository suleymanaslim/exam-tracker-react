import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const alice = '11111111-1111-4111-8111-111111111111'
const bob = '22222222-2222-4222-8222-222222222222'
const admin = '33333333-3333-4333-8333-333333333333'
const resource = '44444444-4444-4444-8444-444444444444'
const ids = [1, 2, 3].map(n => `55555555-5555-4555-8555-${String(n).padStart(12, '0')}`)

test('undo_video_completion returns a completed split video to its planned day, owner/admin only', async t => {
  const db = new PGlite()
  try {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      GRANT USAGE ON SCHEMA auth TO authenticated, anon; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, anon;
      CREATE TABLE public.profiles (id uuid PRIMARY KEY, role text);
      CREATE TABLE public.video_plan_items (id uuid PRIMARY KEY, user_id uuid NOT NULL, resource_id uuid NOT NULL, date date NOT NULL, video_count integer DEFAULT 1, watched_count integer DEFAULT 0, is_completed boolean DEFAULT false, sort_order integer DEFAULT 0);
      INSERT INTO public.profiles VALUES ('${alice}', 'user'), ('${bob}', 'user'), ('${admin}', 'admin');
      INSERT INTO public.video_plan_items(id,user_id,resource_id,date) VALUES
        ('${ids[0]}','${alice}','${resource}','2026-01-07'), ('${ids[1]}','${bob}','${resource}','2026-01-08'), ('${ids[2]}','${alice}','${resource}','2026-01-09');
      ALTER TABLE public.video_plan_items ENABLE ROW LEVEL SECURITY;
      CREATE POLICY own_or_admin ON public.video_plan_items FOR ALL TO authenticated USING (user_id = auth.uid() OR EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin')) WITH CHECK (user_id = auth.uid() OR EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='admin'));
      GRANT SELECT ON public.profiles TO authenticated;
      GRANT SELECT, INSERT, UPDATE, DELETE ON public.video_plan_items TO authenticated;`)
    for (const file of ['video_watch_parts.sql', 'video_watch_undo.sql', 'video_watch_undo.sql']) {
      await db.exec(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), 'utf8'))
    }
    const as = async uid => { await db.exec('RESET ROLE'); await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [uid]); await db.exec('SET ROLE authenticated') }
    const row = async id => (await db.query('SELECT *, date::text AS date, completion_week::text AS completion_week, planned_date::text AS planned_date FROM public.video_plan_items WHERE id=$1', [id])).rows[0]
    const save = (id, total, done) => db.query('SELECT * FROM public.set_video_watch_parts($1,$2,$3)', [id, total, done])
    const undo = id => db.query('SELECT * FROM public.undo_video_completion($1)', [id])

    await as(alice); await save(ids[0], 3, 3)
    await as(bob); await save(ids[1], 2, 2)
    await as(alice)

    await t.test('owner undoes completion: back to planned date, last part unwatched, unlocked', async () => {
      assert.notEqual((await row(ids[0])).completion_week, null)
      await undo(ids[0])
      const item = await row(ids[0])
      assert.equal(item.completion_week, null)
      assert.equal(item.date, '2026-01-07')
      assert.equal(item.watch_parts_done, 2)
      assert.equal(item.watched_count, 0)
      assert.equal(item.is_completed, false)
      await db.query('UPDATE public.video_plan_items SET date=$2 WHERE id=$1', [ids[0], '2026-01-10'])
      assert.equal((await row(ids[0])).date, '2026-01-10')
    })
    await t.test('undo is idempotent and the lock stays for direct updates', async () => {
      await undo(ids[0])
      assert.equal((await row(ids[0])).watch_parts_done, 2)
      await save(ids[0], 3, 3)
      await assert.rejects(db.query('UPDATE public.video_plan_items SET completion_week=NULL WHERE id=$1', [ids[0]]), { code: '23514' })
    })
    await t.test('other users and anonymous requests are denied; admin is allowed', async () => {
      await assert.rejects(undo(ids[1]), { code: '42501' })
      await as(''); await assert.rejects(undo(ids[0]), { code: '42501' })
      await as(admin)
      assert.notEqual((await row(ids[1])).completion_week, null)
      await undo(ids[1])
      assert.equal((await row(ids[1])).completion_week, null)
      assert.equal((await row(ids[1])).date, '2026-01-08')
    })
    await t.test('missing rows are denied', async () => {
      await assert.rejects(undo('99999999-9999-4999-8999-999999999999'), { code: '42501' })
    })
  } finally { await db.close() }
})
