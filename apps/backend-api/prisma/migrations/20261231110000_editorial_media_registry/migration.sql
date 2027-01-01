BEGIN;
CREATE TYPE public.media_asset_status AS ENUM ('ACTIVE','DELETING','DELETE_FAILED','DELETED');
CREATE TYPE public.news_media_placement AS ENUM ('COVER','GALLERY','INLINE');
-- Only verified editorial objects are ACTIVE. Invalid-upload cleanup tombstones
-- are deliberately non-active; the provider key is never recycled by the API.
CREATE TABLE public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider varchar(64) NOT NULL, public_id varchar(300) NOT NULL,
  resource_type varchar(16) NOT NULL, url text NOT NULL, format varchar(32) NOT NULL,
  byte_size integer NOT NULL CHECK(byte_size >= 0),
  rights varchar(1000), credit varchar(300), verified boolean NOT NULL,
  verified_by uuid NOT NULL, status public.media_asset_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz(6) NOT NULL DEFAULT now(), updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_media_asset_provider_id UNIQUE(provider,public_id),
  CONSTRAINT uq_media_asset_url UNIQUE(url),
  CONSTRAINT chk_media_asset_verified CHECK(status <> 'ACTIVE' OR (verified AND byte_size > 0)),
  CONSTRAINT chk_media_asset_url CHECK(octet_length(url) BETWEEN 1 AND 2048)
);
CREATE INDEX idx_media_asset_status_page ON public.media_assets(status,id);
CREATE TABLE public.news_media_references (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  news_id bigint NOT NULL, version integer NOT NULL,
  placement public.news_media_placement NOT NULL,
  ordinal integer NOT NULL CHECK(ordinal >= 0),
  source_url text NOT NULL, source_url_hash varchar(64) NOT NULL,
  source_host text, source_public_id text, asset_id uuid,
  CONSTRAINT uq_news_media_placement UNIQUE(news_id,version,placement,ordinal),
  CONSTRAINT fk_news_media_revision FOREIGN KEY(news_id,version)
    REFERENCES public.news_revisions(news_id,version) ON DELETE RESTRICT,
  CONSTRAINT fk_news_media_asset FOREIGN KEY(asset_id)
    REFERENCES public.media_assets(id) ON DELETE RESTRICT
);
CREATE INDEX idx_news_media_asset_page ON public.news_media_references(asset_id,id);
CREATE INDEX idx_news_media_source_hash ON public.news_media_references(source_url_hash);
CREATE INDEX idx_news_media_source_host ON public.news_media_references(source_host);
-- Existing revisions remain unindexed until an operator runs the explicit
-- inventory/linker. Deletion fails closed rather than guessing legacy URLs.
ALTER TABLE public.news_revisions ADD COLUMN media_references_indexed boolean NOT NULL DEFAULT false;
CREATE INDEX idx_news_media_unindexed ON public.news_revisions(news_id,version) WHERE NOT media_references_indexed;

-- One short DB-only write lock. Unlike an advisory lock alone, a stale
-- SERIALIZABLE revision transaction must retry on a concurrent epoch write.
CREATE TABLE public.media_registry_state (id integer PRIMARY KEY CHECK(id=1), epoch bigint NOT NULL DEFAULT 0);
INSERT INTO public.media_registry_state(id) VALUES(1);

-- A product association using an editorial object cannot race a deletion.
-- Normal product/dosage upload kinds and URLs are otherwise unchanged.
CREATE FUNCTION public.guard_catalog_media_reference() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE u text; p text;
BEGIN
  IF TG_TABLE_NAME='product_images' THEN
    u:=NEW.image_url; p:=NEW.public_id;
    IF TG_OP='UPDATE' AND u IS NOT DISTINCT FROM OLD.image_url AND p IS NOT DISTINCT FROM OLD.public_id THEN RETURN NEW; END IF;
  ELSE
    u:=NEW.icon_url; p:=NEW.icon_public_id;
    IF TG_OP='UPDATE' AND u IS NOT DISTINCT FROM OLD.icon_url AND p IS NOT DISTINCT FROM OLD.icon_public_id THEN RETURN NEW; END IF;
  END IF;
  IF u IS NULL AND p IS NULL THEN RETURN NEW; END IF;
  UPDATE public.media_registry_state SET epoch=epoch+1 WHERE id=1;
  IF EXISTS(SELECT 1 FROM public.media_assets a WHERE (a.url=u OR a.public_id=p) AND a.status<>'ACTIVE') THEN
    RAISE EXCEPTION 'Media asset is unavailable' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER product_image_media_guard BEFORE INSERT OR UPDATE OF image_url,public_id ON public.product_images
FOR EACH ROW EXECUTE FUNCTION public.guard_catalog_media_reference();
CREATE TRIGGER dosage_icon_media_guard BEFORE INSERT OR UPDATE OF icon_url,icon_public_id ON public.dosage_forms
FOR EACH ROW EXECUTE FUNCTION public.guard_catalog_media_reference();

-- Verified identity is immutable and deleted provider IDs never reactivate.
-- Defend the essential reference check even if a caller updates status
-- directly rather than using the API transaction.
CREATE FUNCTION public.guard_media_asset_state() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
  IF (NEW.id,NEW.provider,NEW.public_id,NEW.resource_type,NEW.url,NEW.format,NEW.byte_size,NEW.verified,NEW.verified_by,NEW.created_at)
    IS DISTINCT FROM (OLD.id,OLD.provider,OLD.public_id,OLD.resource_type,OLD.url,OLD.format,OLD.byte_size,OLD.verified,OLD.verified_by,OLD.created_at) THEN
    RAISE EXCEPTION 'Verified media identity is immutable' USING ERRCODE='55000';
  END IF;
  IF NEW.status<>OLD.status THEN
    IF NOT ((OLD.status IN ('ACTIVE','DELETE_FAILED') AND NEW.status='DELETING')
      OR (OLD.status='DELETING' AND NEW.status IN ('DELETED','DELETE_FAILED'))) THEN
      RAISE EXCEPTION 'Invalid media lifecycle transition' USING ERRCODE='55000';
    END IF;
    IF NEW.status='DELETING' AND (
      EXISTS(SELECT 1 FROM public.news_media_references r WHERE r.asset_id=OLD.id OR r.source_url=OLD.url OR r.source_public_id=OLD.public_id)
      OR EXISTS(SELECT 1 FROM public.product_images p WHERE p.image_url=OLD.url OR p.public_id=OLD.public_id)
      OR EXISTS(SELECT 1 FROM public.dosage_forms d WHERE d.icon_url=OLD.url OR d.icon_public_id=OLD.public_id)
    ) THEN RAISE EXCEPTION 'Media asset has saved references' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER media_asset_state_guard BEFORE UPDATE ON public.media_assets
FOR EACH ROW EXECUTE FUNCTION public.guard_media_asset_state();

-- A linked placement may only point to its exact verified active URL.
-- Historical source fields and already-resolved identities are append-only.
CREATE FUNCTION public.guard_news_media_reference() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE a public.media_assets%ROWTYPE;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF (NEW.news_id,NEW.version,NEW.placement,NEW.ordinal,NEW.source_url,NEW.source_url_hash,NEW.source_host,NEW.source_public_id)
      IS DISTINCT FROM (OLD.news_id,OLD.version,OLD.placement,OLD.ordinal,OLD.source_url,OLD.source_url_hash,OLD.source_host,OLD.source_public_id)
      OR (OLD.asset_id IS NOT NULL AND NEW.asset_id IS DISTINCT FROM OLD.asset_id) THEN
      RAISE EXCEPTION 'Historical media placement is immutable' USING ERRCODE='55000';
    END IF;
  END IF;
  IF NEW.asset_id IS NOT NULL THEN
    SELECT * INTO a FROM public.media_assets WHERE id=NEW.asset_id FOR UPDATE;
    IF NOT FOUND OR a.status<>'ACTIVE' OR NOT a.verified OR a.url<>NEW.source_url
      OR (NEW.source_public_id IS NOT NULL AND NEW.source_public_id<>a.public_id) THEN
      RAISE EXCEPTION 'Media placement does not match an active verified asset' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER news_media_reference_guard BEFORE INSERT OR UPDATE ON public.news_media_references
FOR EACH ROW EXECUTE FUNCTION public.guard_news_media_reference();

ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news_media_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_registry_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.media_assets,public.news_media_references,public.media_registry_state FROM PUBLIC;
DO $$
DECLARE
  runtime_role text:=COALESCE(NULLIF(current_setting('dx.runtime_role',true),''),CASE WHEN EXISTS(SELECT 1 FROM pg_roles WHERE rolname='app_role') THEN 'app_role' ELSE current_user::text END);
  api_role text;
BEGIN
  IF runtime_role IN ('anon','authenticated') THEN RAISE EXCEPTION 'Media registry requires a private API role'; END IF;
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated',runtime_role] LOOP
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON public.media_assets,public.news_media_references,public.media_registry_state FROM %I',api_role);
    END IF;
  END LOOP;
  EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.media_assets, public.news_media_references TO %I', runtime_role);
  EXECUTE format('GRANT SELECT, UPDATE ON public.media_registry_state TO %I',runtime_role);
  EXECUTE format('CREATE POLICY media_assets_runtime ON public.media_assets FOR ALL TO %I USING(true) WITH CHECK(true)',runtime_role);
  EXECUTE format('CREATE POLICY news_media_runtime ON public.news_media_references FOR ALL TO %I USING(true) WITH CHECK(true)',runtime_role);
  EXECUTE format('CREATE POLICY media_registry_runtime ON public.media_registry_state FOR ALL TO %I USING(true) WITH CHECK(true)',runtime_role);
END $$;

-- Role catalogue: independent asset library permission, existing administrators
-- only get destructive power. Publishing editor can inspect/edit rights metadata.
INSERT INTO public.permissions(code,resource,action) VALUES
 ('media_assets.view','media_assets','view'),('media_assets.update','media_assets','update'),('media_assets.delete','media_assets','delete')
ON CONFLICT(code) DO NOTHING;
INSERT INTO public.role_permissions(role_id,permission_code)
 SELECT r.id,p.code FROM public.roles r CROSS JOIN public.permissions p
 WHERE r.name IN ('admin','superadmin','publishing_editor') AND p.resource='media_assets'
 AND (r.name <> 'publishing_editor' OR p.action <> 'delete')
ON CONFLICT DO NOTHING;
COMMIT;
