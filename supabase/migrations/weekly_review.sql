-- Haftalık Değerlendirme: adminin kişi için gün gün yazdığı yorumlar.
-- Yalnızca adminler okur ve yazar; kişinin kendisi bu notları görmez.
CREATE TABLE IF NOT EXISTS public.weekly_review_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL,
  note text NOT NULL DEFAULT '',
  admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, day)
);
CREATE INDEX IF NOT EXISTS weekly_review_notes_user_day ON public.weekly_review_notes (user_id, day);

ALTER TABLE public.weekly_review_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage weekly review notes" ON public.weekly_review_notes;
CREATE POLICY "Admins manage weekly review notes" ON public.weekly_review_notes
  FOR ALL TO authenticated
  USING ((SELECT public.weekly_plan_is_admin()))
  WITH CHECK ((SELECT public.weekly_plan_is_admin()) AND admin_id = (SELECT auth.uid()));
REVOKE ALL ON public.weekly_review_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weekly_review_notes TO authenticated;
