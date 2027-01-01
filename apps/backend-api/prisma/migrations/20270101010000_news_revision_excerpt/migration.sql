-- Additive rollout: nullable means the legacy revision still needs the
-- application sanitizer backfill. Empty string is a valid title-only draft.
-- Full content and immutable publication metadata are unchanged.
ALTER TABLE public.news_revisions ADD COLUMN excerpt varchar(320);
