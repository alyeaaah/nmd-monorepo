BEGIN;
CREATE TYPE public.contact_delivery_status AS ENUM ('PENDING','SENDING','SENT','FAILED','NEEDS_REVIEW','BLOCKED');
CREATE TYPE public.contact_delivery_attempt_outcome AS ENUM ('CLAIMED','ACCEPTED','RETRYABLE','FAILED','AMBIGUOUS');
CREATE TYPE public.contact_delivery_resolution_outcome AS ENUM ('CONFIRMED_ACCEPTED','CONFIRMED_NOT_ACCEPTED');

-- No historical backfill: do not unexpectedly mail old submissions. All new
-- submissions and their delivery records are inserted atomically by the API.
CREATE TABLE public.contact_deliveries (
  submission_id bigint PRIMARY KEY REFERENCES public."contact-submissions"(id) ON DELETE CASCADE,
  recipient varchar(255),
  message_id varchar(255) NOT NULL UNIQUE,
  status public.contact_delivery_status NOT NULL DEFAULT 'PENDING',
  attempt_count integer NOT NULL DEFAULT 0,
  attempt_limit integer NOT NULL DEFAULT 3,
  next_attempt_at timestamptz(6) NOT NULL DEFAULT now(),
  claim_token uuid,
  lease_until timestamptz(6),
  accepted_at timestamptz(6),
  safe_code varchar(40),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CHECK (attempt_limit BETWEEN 3 AND 6 AND attempt_count BETWEEN 0 AND attempt_limit),
  CHECK ((status = 'SENDING') = (claim_token IS NOT NULL AND lease_until IS NOT NULL)),
  CHECK ((claim_token IS NULL) = (lease_until IS NULL)),
  CHECK ((status = 'SENT') = (accepted_at IS NOT NULL))
);
CREATE INDEX idx_contact_delivery_due ON public.contact_deliveries(status,next_attempt_at,submission_id);
CREATE INDEX idx_contact_delivery_lease ON public.contact_deliveries(status,lease_until);
CREATE TABLE public.contact_delivery_attempts (
  submission_id bigint NOT NULL REFERENCES public.contact_deliveries(submission_id) ON DELETE CASCADE,
  attempt_number integer NOT NULL CHECK (attempt_number BETWEEN 1 AND 6),
  outcome public.contact_delivery_attempt_outcome NOT NULL DEFAULT 'CLAIMED',
  safe_code varchar(40),
  started_at timestamptz(6) NOT NULL DEFAULT now(),
  finished_at timestamptz(6),
  PRIMARY KEY(submission_id,attempt_number),
  CHECK ((outcome = 'CLAIMED') = (finished_at IS NULL))
);
CREATE TABLE public.contact_delivery_resolutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id bigint NOT NULL REFERENCES public.contact_deliveries(submission_id) ON DELETE CASCADE,
  actor_id uuid NOT NULL,
  outcome public.contact_delivery_resolution_outcome NOT NULL,
  previous_status public.contact_delivery_status NOT NULL,
  previous_attempt_count integer NOT NULL,
  resolved_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX idx_contact_delivery_resolution ON public.contact_delivery_resolutions(submission_id,resolved_at);
DO $$
DECLARE
  runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role',true),''), CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname='app_role') THEN 'app_role' ELSE current_user::text END);
  api_role text; relation_name text;
BEGIN
  IF runtime_role IN ('anon','authenticated') THEN RAISE EXCEPTION 'Contact delivery requires a private API role'; END IF;
  FOREACH relation_name IN ARRAY ARRAY['contact_deliveries','contact_delivery_attempts','contact_delivery_resolutions'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',relation_name);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC',relation_name);
    FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I',relation_name,api_role);
      END IF;
    END LOOP;
    EXECUTE format('GRANT SELECT,INSERT ON public.%I TO %I',relation_name,runtime_role);
    EXECUTE format('CREATE POLICY contact_delivery_read ON public.%I FOR SELECT TO %I USING (true)',relation_name,runtime_role);
    EXECUTE format('CREATE POLICY contact_delivery_insert ON public.%I FOR INSERT TO %I WITH CHECK (true)',relation_name,runtime_role);
    IF relation_name <> 'contact_delivery_resolutions' THEN
      EXECUTE format('GRANT UPDATE ON public.%I TO %I',relation_name,runtime_role);
      EXECUTE format('CREATE POLICY contact_delivery_update ON public.%I FOR UPDATE TO %I USING (true) WITH CHECK (true)',relation_name,runtime_role);
    ELSE
      EXECUTE format('REVOKE UPDATE,DELETE,TRUNCATE ON public.%I FROM %I',relation_name,runtime_role);
    END IF;
  END LOOP;
END $$;
COMMIT;
