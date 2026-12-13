-- Run once in Supabase SQL Editor after video_watch_parts.sql, before deploying this feature.
-- Lets a user undo the completion of a split video: the Monday record returns to
-- its planned day with the last part unwatched. Existing data is not changed.
BEGIN;

-- Same guard as video_watch_parts.sql; completed rows stay locked unless
-- undo_video_completion() has set the transaction-local flag below.
CREATE OR REPLACE FUNCTION public.guard_video_watch_parts()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.completion_week IS NOT NULL AND NEW IS DISTINCT FROM OLD
    AND coalesce(current_setting('app.video_undo', true), '') <> 'on' THEN
    RAISE EXCEPTION 'Completed video is locked; delete the record to remove it' USING ERRCODE = '23514';
  END IF;
  IF NEW.watch_parts_total NOT BETWEEN 1 AND 4 OR NEW.watch_parts_done < 0
    OR NEW.watch_parts_done > NEW.watch_parts_total THEN
    RAISE EXCEPTION 'Invalid video parts' USING ERRCODE = '23514';
  END IF;
  IF NEW.watch_parts_total > 1 THEN
    IF NEW.video_count IS DISTINCT FROM 1 THEN
      RAISE EXCEPTION 'Only single videos can be split' USING ERRCODE = '23514';
    END IF;
    NEW.watched_count := CASE WHEN NEW.watch_parts_done = NEW.watch_parts_total THEN 1 ELSE 0 END;
    NEW.is_completed := NEW.watch_parts_done = NEW.watch_parts_total;
    NEW.completion_week := CASE WHEN NEW.is_completed
      THEN coalesce(NEW.completion_week, date_trunc('week', now() AT TIME ZONE 'Europe/Istanbul')::date) ELSE NULL END;
    -- A caller cannot assign completion to a different week.
    IF TG_OP = 'INSERT' OR OLD.completion_week IS NULL THEN
      NEW.completion_week := CASE WHEN NEW.is_completed
        THEN date_trunc('week', now() AT TIME ZONE 'Europe/Istanbul')::date ELSE NULL END;
    END IF;
    IF NEW.completion_week IS NOT NULL THEN
      NEW.planned_date := coalesce(NEW.planned_date, NEW.date);
      NEW.date := NEW.completion_week;
    END IF;
  ELSIF NEW.watch_parts_done <> 0 OR NEW.completion_week IS NOT NULL THEN
    RAISE EXCEPTION 'Split progress requires a split video' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.undo_video_completion(p_item_id uuid)
RETURNS public.video_plan_items LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE item public.video_plan_items%ROWTYPE;
BEGIN
  SELECT * INTO item FROM public.video_plan_items WHERE id = p_item_id FOR UPDATE;
  IF auth.uid() IS NULL OR NOT FOUND OR (item.user_id <> auth.uid() AND NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  )) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501'; END IF;
  -- Retrying an undo that already happened returns the row unchanged.
  IF item.completion_week IS NULL THEN RETURN item; END IF;
  PERFORM set_config('app.video_undo', 'on', true);
  UPDATE public.video_plan_items
    SET completion_week = NULL,
        date = coalesce(item.planned_date, item.date),
        watch_parts_done = greatest(0, item.watch_parts_total - 1)
    WHERE id = item.id RETURNING * INTO item;
  PERFORM set_config('app.video_undo', 'off', true);
  RETURN item;
END;
$$;
REVOKE ALL ON FUNCTION public.undo_video_completion(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.undo_video_completion(uuid) TO authenticated;
COMMIT;
