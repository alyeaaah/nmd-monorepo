BEGIN;
ALTER TABLE public.news_ai_generations
 ADD COLUMN request_hash varchar(64),
 ADD COLUMN reserved_cost_micros bigint NOT NULL DEFAULT 0 CHECK(reserved_cost_micros>=0),
 ADD COLUMN source_evidence jsonb,
 ADD COLUMN accepted_fields text[] NOT NULL DEFAULT '{}',
 ADD CONSTRAINT chk_news_ai_request_hash CHECK(request_hash IS NULL OR request_hash ~ '^[0-9a-f]{64}$'),
 ADD CONSTRAINT chk_news_ai_source_evidence CHECK(source_evidence IS NULL OR
    (jsonb_typeof(source_evidence)='array' AND outcome IN ('SUCCEEDED','ACCEPTED'))),
 ADD CONSTRAINT chk_news_ai_accepted_fields CHECK (
    accepted_fields <@ ARRAY['title','summary','body']::text[]
    AND (outcome='ACCEPTED' OR cardinality(accepted_fields)=0)
 );
CREATE INDEX idx_news_ai_requester_rate ON public.news_ai_generations(requester_id,created_at);
CREATE INDEX idx_news_ai_provider_budget ON public.news_ai_generations(provider,created_at);

-- The previous migration's guard still applies. Add immutable request/budget
-- reservations and freeze the selected evidence and fields after acceptance.
CREATE FUNCTION public.guard_news_ai_suggestion_controls() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF (NEW.request_hash,NEW.reserved_cost_micros) IS DISTINCT FROM (OLD.request_hash,OLD.reserved_cost_micros)
 OR (OLD.outcome='ACCEPTED' AND (NEW.source_evidence,NEW.accepted_fields)
       IS DISTINCT FROM (OLD.source_evidence,OLD.accepted_fields))
 THEN RAISE EXCEPTION 'AI request reservation and accepted evidence are immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER news_ai_suggestion_controls_guard BEFORE UPDATE ON public.news_ai_generations
FOR EACH ROW EXECUTE FUNCTION public.guard_news_ai_suggestion_controls();
COMMIT;
