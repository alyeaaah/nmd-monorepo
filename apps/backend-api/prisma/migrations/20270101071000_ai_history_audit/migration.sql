BEGIN;

-- The existing append-only history and numeric cursor remain authoritative.
-- Multiple regeneration requests may share a base revision.
ALTER TABLE public.news_publication_events
  ADD COLUMN ai_generation_id uuid,
  ADD CONSTRAINT fk_news_publication_event_generation
    FOREIGN KEY (news_id, ai_generation_id)
    REFERENCES public.news_ai_generations(news_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT chk_news_publication_event_ai_kind CHECK (
    ((kind IN ('AI_GENERATION_REQUESTED','AI_GENERATED','AI_SUGGESTION_ACCEPTED'))
      = (ai_generation_id IS NOT NULL))
    AND (ai_generation_id IS NULL OR actor_kind IN ('STAFF_ACCOUNT','UNKNOWN'))
  );
ALTER TABLE public.news_publication_events DROP CONSTRAINT uq_news_publication_event_action;
CREATE UNIQUE INDEX uq_news_publication_event_action
  ON public.news_publication_events(news_id, version, kind)
  WHERE ai_generation_id IS NULL;
CREATE UNIQUE INDEX uq_news_publication_event_generation_action
  ON public.news_publication_events(news_id, ai_generation_id, kind)
  WHERE ai_generation_id IS NOT NULL;

-- Historical timestamps we can actually prove. The request and accepted time
-- were retained in the private, guarded generation record; old completion time
-- is not known, so do not manufacture a historical AI_GENERATED event.
INSERT INTO public.news_publication_events
  (news_id,version,kind,actor_kind,actor_id,occurred_at,ai_generation_id)
SELECT news_id,base_version,'AI_GENERATION_REQUESTED',
  CASE WHEN requester_id IS NULL THEN 'UNKNOWN'::public.news_publication_actor_kind ELSE 'STAFF_ACCOUNT'::public.news_publication_actor_kind END,
  requester_id,created_at,id
FROM public.news_ai_generations
ORDER BY created_at,id;
INSERT INTO public.news_publication_events
  (news_id,version,kind,actor_kind,actor_id,occurred_at,ai_generation_id)
SELECT news_id,accepted_version,'AI_SUGGESTION_ACCEPTED',
  CASE WHEN requester_id IS NULL THEN 'UNKNOWN'::public.news_publication_actor_kind ELSE 'STAFF_ACCOUNT'::public.news_publication_actor_kind END,
  requester_id,accepted_at,id
FROM public.news_ai_generations WHERE outcome='ACCEPTED'
ORDER BY accepted_at,id;

-- Invoker has the existing private INSERT permission on publication events
-- and USAGE on the sequence. No additional grant and no SECURITY DEFINER.
-- This is part of the same transaction as reservation/completion/acceptance.
-- Use the same database clock and millisecond precision as human events,
-- avoiding application/DB clock skew or mixed-precision ordering inversions.
-- Historical backfill above uses only the times actually retained.
CREATE FUNCTION public.record_news_ai_history_event() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE actor public.news_publication_actor_kind :=
  CASE WHEN NEW.requester_id IS NULL THEN 'UNKNOWN'::public.news_publication_actor_kind ELSE 'STAFF_ACCOUNT'::public.news_publication_actor_kind END;
BEGIN
  IF TG_OP='INSERT' THEN
    INSERT INTO public.news_publication_events
      (news_id,version,kind,actor_kind,actor_id,occurred_at,ai_generation_id)
    VALUES(NEW.news_id,NEW.base_version,'AI_GENERATION_REQUESTED',actor,NEW.requester_id,date_trunc('milliseconds',clock_timestamp()),NEW.id);
    RETURN NEW;
  END IF;
  IF OLD.outcome IS DISTINCT FROM NEW.outcome THEN
    IF NEW.outcome='SUCCEEDED' THEN
      INSERT INTO public.news_publication_events
        (news_id,version,kind,actor_kind,actor_id,occurred_at,ai_generation_id)
      VALUES(NEW.news_id,NEW.base_version,'AI_GENERATED',actor,NEW.requester_id,date_trunc('milliseconds',clock_timestamp()),NEW.id);
    ELSIF NEW.outcome='ACCEPTED' THEN
      INSERT INTO public.news_publication_events
        (news_id,version,kind,actor_kind,actor_id,occurred_at,ai_generation_id)
      VALUES(NEW.news_id,NEW.accepted_version,'AI_SUGGESTION_ACCEPTED',actor,NEW.requester_id,date_trunc('milliseconds',clock_timestamp()),NEW.id);
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER news_ai_publication_history
  AFTER INSERT OR UPDATE OF outcome ON public.news_ai_generations
  FOR EACH ROW EXECUTE FUNCTION public.record_news_ai_history_event();

COMMIT;
