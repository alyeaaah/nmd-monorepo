-- Reproducible isolated migration fixture. Run on a disposable database
-- containing the exact migration prefix 56, never on staging or production.
DO $$
DECLARE category bigint; live_id bigint; draft_id bigint;
BEGIN
 IF current_database() !~ '^issue85_backfill_[0-9]+$' OR
   (SELECT count(*) FROM public._prisma_migrations WHERE finished_at IS NOT NULL) <> 56
 THEN RAISE EXCEPTION 'Expected local disposable 56-migration fixture'; END IF;
 INSERT INTO public.news_categories(name,slug) VALUES ('Synthetic backfill','synthetic-backfill') RETURNING id INTO category;
 INSERT INTO public.news(title,slug,author,category_id,publication_status)
 VALUES ('Synthetic approved','backfill-existing-proof-published','Fixture',category,'DRAFT') RETURNING id INTO live_id;
 INSERT INTO public.news_revisions(news_id,version,status,baseline_import,title,author,category_id,content)
 VALUES (live_id,1,'APPROVED',true,'Synthetic approved','Fixture',category,'%3Cp%3ECaf%26%23xE9%3B%20legacybackfillword%3C%2Fp%3E');
 UPDATE public.news SET publication_status='PUBLISHED',live_revision_version=1,published_at=clock_timestamp() WHERE id=live_id;
 INSERT INTO public.news(title,slug,author,category_id,publication_status)
 VALUES ('Synthetic private','backfill-existing-proof-private','Fixture',category,'DRAFT') RETURNING id INTO draft_id;
 INSERT INTO public.news_revisions(news_id,version,status,title,author,category_id,content)
 VALUES (draft_id,1,'DRAFT','Synthetic private','Fixture',category,'%3Cp%3Eprivatebackfillword%3C%2Fp%3E');
END $$;
-- After normal migration 57 and smoke, the first result is 1 and second is 0:
-- SELECT count(*) FROM public.news_public_search WHERE document @@ plainto_tsquery('simple',public.nmdc_search_fold('cafe legacybackfillword'));
-- SELECT count(*) FROM public.news_public_search WHERE document @@ plainto_tsquery('simple','privatebackfillword');
