BEGIN;
ALTER TABLE public.permissions DROP CONSTRAINT "CHK_permissions_action";
ALTER TABLE public.permissions ADD CONSTRAINT "CHK_permissions_action"
 CHECK (action IN ('view','create','update','delete') OR code='news.publish'
 OR (resource='news' AND code='news.upload' AND action='upload')
 OR (resource='news' AND code='news.generate' AND action='generate'));
-- Seed the dedicated permission; the existing superadmin may explicitly delegate it.
-- No publishing permission or ordinary reporter grant is added.
INSERT INTO public.permissions(code,resource,action) VALUES ('news.generate','news','generate') ON CONFLICT(code) DO NOTHING;
INSERT INTO public.role_permissions(role_id,permission_code)
 SELECT id,'news.generate' FROM public.roles WHERE name='superadmin'
 ON CONFLICT DO NOTHING;

CREATE TYPE public.news_ai_generation_outcome AS ENUM ('PENDING','SUCCEEDED','FAILED','DISCARDED','EXPIRED','ACCEPTED');
CREATE TABLE public.news_ai_generations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 news_id bigint NOT NULL,
 base_version integer NOT NULL,
 requester_id uuid,
 provider varchar(64) NOT NULL,
 model varchar(128) NOT NULL,
 template_version varchar(64) NOT NULL,
 request_id varchar(128) NOT NULL,
 outcome public.news_ai_generation_outcome NOT NULL DEFAULT 'PENDING',
 suggestion jsonb,
 created_at timestamptz(6) NOT NULL DEFAULT now(),
 expires_at timestamptz(6) NOT NULL,
 accepted_version integer,
 accepted_at timestamptz(6),
 CONSTRAINT uq_news_ai_story_generation UNIQUE(news_id,id),
 CONSTRAINT uq_news_ai_request UNIQUE(requester_id,request_id),
 CONSTRAINT fk_news_ai_requester FOREIGN KEY(requester_id) REFERENCES public.users(id) ON DELETE SET NULL,
 CONSTRAINT fk_news_ai_base FOREIGN KEY(news_id,base_version) REFERENCES public.news_revisions(news_id,version) ON DELETE RESTRICT,
 CONSTRAINT fk_news_ai_accepted FOREIGN KEY(news_id,accepted_version) REFERENCES public.news_revisions(news_id,version) ON DELETE RESTRICT,
 CONSTRAINT chk_news_ai_outcome CHECK (
   (outcome='ACCEPTED' AND accepted_version IS NOT NULL AND accepted_version=base_version+1 AND accepted_at IS NOT NULL AND accepted_at<=expires_at)
   OR (outcome<>'ACCEPTED' AND accepted_version IS NULL AND accepted_at IS NULL)),
 CONSTRAINT chk_news_ai_expiry CHECK(expires_at>created_at AND expires_at<=created_at+interval '24 hours'),
 CONSTRAINT chk_news_ai_suggestion CHECK (
   (outcome='SUCCEEDED' AND suggestion IS NOT NULL)
   OR (outcome<>'SUCCEEDED' AND suggestion IS NULL))
);
CREATE INDEX idx_news_ai_expiry ON public.news_ai_generations(outcome,expires_at);
CREATE FUNCTION public.guard_news_ai_generation() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF (NEW.id,NEW.news_id,NEW.base_version,NEW.provider,NEW.model,NEW.template_version,NEW.request_id,NEW.created_at,NEW.expires_at)
   IS DISTINCT FROM (OLD.id,OLD.news_id,OLD.base_version,OLD.provider,OLD.model,OLD.template_version,OLD.request_id,OLD.created_at,OLD.expires_at)
   OR (NEW.requester_id IS DISTINCT FROM OLD.requester_id AND NEW.requester_id IS NOT NULL)
   OR (OLD.outcome='ACCEPTED' AND (NEW.outcome,NEW.accepted_version,NEW.accepted_at,NEW.suggestion)
       IS DISTINCT FROM (OLD.outcome,OLD.accepted_version,OLD.accepted_at,OLD.suggestion))
   OR (OLD.outcome<>NEW.outcome AND NOT (
      (OLD.outcome='PENDING' AND NEW.outcome IN ('SUCCEEDED','FAILED','DISCARDED','EXPIRED'))
      OR (OLD.outcome='SUCCEEDED' AND NEW.outcome IN ('ACCEPTED','DISCARDED','EXPIRED'))
   ))
 THEN RAISE EXCEPTION 'AI generation identity and accepted metadata are immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER news_ai_generation_guard BEFORE UPDATE ON public.news_ai_generations
FOR EACH ROW EXECUTE FUNCTION public.guard_news_ai_generation();

CREATE TABLE public.news_ai_revision_sources (
 news_id bigint NOT NULL,
 version integer NOT NULL,
 generation_id uuid NOT NULL,
 CONSTRAINT pk_news_ai_revision_sources PRIMARY KEY(news_id,version,generation_id),
 CONSTRAINT fk_news_ai_source_revision FOREIGN KEY(news_id,version) REFERENCES public.news_revisions(news_id,version) ON DELETE CASCADE,
 CONSTRAINT fk_news_ai_source_generation FOREIGN KEY(news_id,generation_id) REFERENCES public.news_ai_generations(news_id,id) ON DELETE RESTRICT
);
CREATE INDEX idx_news_ai_source_generation ON public.news_ai_revision_sources(news_id,generation_id);
-- The application can only add a source to the accepted revision or a
-- later revision which inherits that source from its immediate predecessor.
-- Readers never depend on mutable suggestion JSON for provenance.
CREATE FUNCTION public.guard_news_ai_revision_source() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE accepted integer;
BEGIN
 SELECT accepted_version INTO accepted FROM public.news_ai_generations
 WHERE news_id=NEW.news_id AND id=NEW.generation_id AND outcome='ACCEPTED';
 IF accepted IS NULL OR NEW.version<accepted OR
    (NEW.version>accepted AND NOT EXISTS(
     SELECT 1 FROM public.news_ai_revision_sources
     WHERE news_id=NEW.news_id AND version=NEW.version-1 AND generation_id=NEW.generation_id
    )) THEN RAISE EXCEPTION 'AI provenance must link an accepted revision or its descendant' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER news_ai_revision_source_guard BEFORE INSERT ON public.news_ai_revision_sources
FOR EACH ROW EXECUTE FUNCTION public.guard_news_ai_revision_source();
ALTER TABLE public.news_ai_generations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news_ai_revision_sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_ai_generations,public.news_ai_revision_sources FROM PUBLIC;
DO $$
DECLARE runtime_role text:=COALESCE(NULLIF(current_setting('dx.runtime_role',true),''),CASE WHEN EXISTS(SELECT 1 FROM pg_roles WHERE rolname='app_role') THEN 'app_role' ELSE current_user::text END);
 api_role text;
BEGIN
 IF runtime_role IN ('anon','authenticated') THEN RAISE EXCEPTION 'AI provenance requires a private API role'; END IF;
 FOREACH api_role IN ARRAY ARRAY['anon','authenticated',runtime_role] LOOP
   IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
     EXECUTE format('REVOKE ALL ON public.news_ai_generations,public.news_ai_revision_sources FROM %I',api_role);
   END IF;
 END LOOP;
 EXECUTE format('GRANT SELECT,INSERT,UPDATE ON public.news_ai_generations TO %I',runtime_role);
 EXECUTE format('GRANT SELECT,INSERT ON public.news_ai_revision_sources TO %I',runtime_role);
 EXECUTE format('CREATE POLICY news_ai_generation_runtime ON public.news_ai_generations FOR ALL TO %I USING(true) WITH CHECK(true)',runtime_role);
 EXECUTE format('CREATE POLICY news_ai_source_runtime ON public.news_ai_revision_sources FOR ALL TO %I USING(true) WITH CHECK(true)',runtime_role);
END $$;
COMMIT;
