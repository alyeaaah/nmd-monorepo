-- Optional structured video only on immutable editorial revisions, not the story row.
-- Existing text/gallery stories are unchanged. No public API-role access is added.
ALTER TABLE public.news_revisions ADD COLUMN video jsonb;
ALTER TABLE public.news_revisions ADD CONSTRAINT ck_news_revision_video_object
  CHECK (video IS NULL OR (jsonb_typeof(video) = 'object' AND octet_length(video::text) <= 150000));
