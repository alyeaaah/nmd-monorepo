BEGIN;
-- Cover attribution belongs to the exact revision. Legacy values remain NULL
-- rather than inventing a credit or changing an approved snapshot.
ALTER TABLE public.news_revisions ADD COLUMN thumbnail_credit varchar(300);
COMMIT;
