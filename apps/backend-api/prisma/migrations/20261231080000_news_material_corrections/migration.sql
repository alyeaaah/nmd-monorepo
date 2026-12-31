BEGIN;
-- Existing revision materiality is unknown; do not invent historical notes.
ALTER TABLE public.news_revisions
  ADD COLUMN material_correction boolean NOT NULL DEFAULT false,
  ADD COLUMN correction_note varchar(2000),
  ADD CONSTRAINT chk_news_revision_correction_note CHECK (
    (material_correction OR correction_note IS NULL)
    AND (correction_note IS NULL OR correction_note ~ '[^[:space:]]')
    AND (status NOT IN ('SUBMITTED', 'APPROVED') OR NOT material_correction OR correction_note IS NOT NULL)
  );
COMMIT;
