-- Additive audit of an explicit human acknowledgement for AI-assisted approvals.
-- Existing human decisions remain valid; no historical AI acknowledgement is inferred.
ALTER TABLE public.news_review_decisions
  ADD COLUMN ai_evidence_reviewed boolean NOT NULL DEFAULT false;
ALTER TABLE public.news_review_decisions
  ADD CONSTRAINT ck_news_review_ai_evidence_approved
  CHECK (NOT ai_evidence_reviewed OR outcome = 'APPROVED');
