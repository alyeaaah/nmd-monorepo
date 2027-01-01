BEGIN;

-- Only a live, approved publication has a searchable document. The projection
-- stores lexemes rather than an extra body copy and is never granted to Data API roles.
CREATE TABLE public.news_public_search (
  news_id bigint PRIMARY KEY,
  version integer NOT NULL,
  document tsvector NOT NULL,
  CONSTRAINT fk_news_public_search_revision FOREIGN KEY (news_id,version)
    REFERENCES public.news_revisions(news_id,version) ON DELETE CASCADE ON UPDATE NO ACTION
);
ALTER TABLE public.news_public_search ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_public_search FROM PUBLIC;

-- Match the canonical encodeURIComponent storage format: raw HTML, literal
-- percentages and malformed/noncanonical escape sequences are not decoded.
-- Rebuild bytes in one set-based aggregation, then validate UTF-8.
CREATE FUNCTION public.nmdc_search_decode_uri(input text) RETURNS text
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=pg_catalog,public AS $$
DECLARE bytes bytea;
BEGIN
  IF position('%' in input)=0 OR input !~ '^([A-Za-z0-9_.!~*''()-]|%[0-9A-F]{2})*$' THEN
    RETURN input;
  END IF;
  IF EXISTS (
    SELECT 1 FROM regexp_matches(input,'%([0-9A-F]{2})','g') AS m
    WHERE CASE WHEN get_byte(decode(m[1],'hex'),0) BETWEEN 1 AND 127
      THEN chr(get_byte(decode(m[1],'hex'),0)) ~ '^[A-Za-z0-9_.!~*''()-]$' ELSE false END
  ) THEN RETURN input; END IF;
  SELECT string_agg(
    CASE WHEN ord=1 THEN convert_to(part,'UTF8')
         ELSE decode(left(part,2),'hex') || convert_to(substr(part,3),'UTF8') END,
    ''::bytea ORDER BY ord
  ) INTO bytes FROM regexp_split_to_table(input,'%') WITH ORDINALITY AS split(part,ord);
  RETURN convert_from(bytes,'UTF8');
EXCEPTION WHEN character_not_in_repertoire OR untranslatable_character THEN
  RETURN input;
END $$;

-- Current approved content was sanitized by the editorial workflow. Strip
-- markup/attributes (including any old script/style blocks), decode visible
-- entity text, then use the same Unicode folding for document and query.
-- Keep the projection bounded; do not expose any text fragment in the API.
CREATE FUNCTION public.nmdc_search_fold(input text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog,public AS $$
  SELECT lower(regexp_replace(normalize(input,NFKD),U&'[\0300-\036F\1AB0-\1AFF\1DC0-\1DFF\20D0-\20FF\FE20-\FE2F]','','g'))
$$;
CREATE FUNCTION public.nmdc_search_visible_text(input text) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE body text; entity text[]; codepoint integer; decoded text;
BEGIN
  body := public.nmdc_search_decode_uri(coalesce(input,''));
  body := regexp_replace(body,'<(script|style)([[:space:]][^>]*)?>.*?</\1[[:space:]]*>',' ','gi');
  body := regexp_replace(body,'<[^>]*>',' ','g');
  -- Most rich-text entities are decoded by sanitize-html at write time.
  -- The legacy representation can still contain numeric or common escapes.
  FOR entity IN SELECT DISTINCT m FROM regexp_matches(body,'&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7});','gi') AS m LOOP
    IF left(lower(entity[1]),2)='#x' THEN
      codepoint := ('x'||lpad(substr(entity[1],3),8,'0'))::bit(32)::integer;
    ELSE codepoint := substr(entity[1],2)::integer; END IF;
    decoded := CASE WHEN codepoint BETWEEN 1 AND 1114111 AND codepoint NOT BETWEEN 55296 AND 57343 THEN chr(codepoint) ELSE ' ' END;
    body := replace(body,'&'||entity[1]||';',decoded);
  END LOOP;
  body := replace(replace(replace(replace(replace(replace(body,'&nbsp;',' '),'&quot;',' '),'&apos;',' '),'&lt;',' '),'&gt;',' '),'&amp;',' ');
  body := regexp_replace(body,'&[[:alpha:]][[:alnum:]]*;',' ','g');
  body := regexp_replace(body,'[[:space:]]+',' ','g');
  -- Keep at most 100k characters from body in the text-search document.
  RETURN public.nmdc_search_fold(left(btrim(body),100000));
END $$;

CREATE FUNCTION public.nmdc_search_vector(headline text,summary text,body text) RETURNS tsvector
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,public AS $$
  SELECT setweight(to_tsvector('pg_catalog.simple',public.nmdc_search_visible_text(headline)),'A')
      || setweight(to_tsvector('pg_catalog.simple',public.nmdc_search_visible_text(summary)),'B')
      || setweight(to_tsvector('pg_catalog.simple',public.nmdc_search_visible_text(body)),'C')
$$;

-- Use the exact approved live pointer in the same transaction as publication,
-- correction, withdrawal or soft delete. No draft or withdrawn body is indexed.
CREATE FUNCTION public.nmdc_refresh_public_news_search() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL OR NEW.publication_status::text <> 'PUBLISHED' OR NEW.live_revision_version IS NULL THEN
    DELETE FROM public.news_public_search WHERE news_id=NEW.id;
    RETURN NEW;
  END IF;
  INSERT INTO public.news_public_search(news_id,version,document)
    SELECT r.news_id,r.version,public.nmdc_search_vector(r.title,r.meta_description,r.content)
    FROM public.news_revisions r
    WHERE r.news_id=NEW.id AND r.version=NEW.live_revision_version AND r.status::text='APPROVED'
    ON CONFLICT(news_id) DO UPDATE SET version=excluded.version,document=excluded.document;
  IF NOT FOUND THEN
    DELETE FROM public.news_public_search WHERE news_id=NEW.id;
  END IF;
  RETURN NEW;
END $$;

-- Backfill only observed live versions. The existing article rows/revisions are
-- untouched. Missing/ineligible live pointers are kept out of the search
-- projection rather than guessed.
INSERT INTO public.news_public_search(news_id,version,document)
  SELECT n.id,r.version,public.nmdc_search_vector(r.title,r.meta_description,r.content)
  FROM public.news n JOIN public.news_revisions r ON r.news_id=n.id AND r.version=n.live_revision_version
  WHERE n.deleted_at IS NULL AND n.publication_status::text='PUBLISHED' AND r.status::text='APPROVED';
CREATE INDEX idx_news_public_search_document ON public.news_public_search USING GIN (document);
CREATE TRIGGER trg_news_public_search_sync AFTER INSERT OR UPDATE OF live_revision_version,publication_status,deleted_at
  ON public.news FOR EACH ROW EXECUTE FUNCTION public.nmdc_refresh_public_news_search();

REVOKE EXECUTE ON FUNCTION public.nmdc_search_decode_uri(text),public.nmdc_search_fold(text),
 public.nmdc_search_visible_text(text),public.nmdc_search_vector(text,text,text),public.nmdc_refresh_public_news_search() FROM PUBLIC;
DO $$
DECLARE runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''), 'app_role');
  api_role text;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=runtime_role AND rolcanlogin AND NOT rolsuper AND NOT rolbypassrls)
    OR runtime_role IN ('anon','authenticated',current_user::text) THEN
    RAISE EXCEPTION 'News search projection requires distinct private runtime role';
  END IF;
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON public.news_public_search FROM %I',api_role);
      EXECUTE format('REVOKE EXECUTE ON FUNCTION public.nmdc_search_decode_uri(text),public.nmdc_search_fold(text),public.nmdc_search_visible_text(text),public.nmdc_search_vector(text,text,text),public.nmdc_refresh_public_news_search() FROM %I',api_role);
    END IF;
  END LOOP;
  EXECUTE format('GRANT SELECT,INSERT (news_id,version,document),UPDATE (version,document),DELETE ON public.news_public_search TO %I',runtime_role);
  EXECUTE format('CREATE POLICY api_runtime_all ON public.news_public_search FOR ALL TO %I USING (true) WITH CHECK (true)',runtime_role);
  EXECUTE format('GRANT EXECUTE ON FUNCTION public.nmdc_search_decode_uri(text),public.nmdc_search_fold(text),public.nmdc_search_visible_text(text),public.nmdc_search_vector(text,text,text),public.nmdc_refresh_public_news_search() TO %I',runtime_role);
END $$;
COMMIT;
