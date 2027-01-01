-- PostgreSQL enum values must be committed before being used in constraints.
ALTER TYPE public.news_publication_event_kind ADD VALUE 'AI_GENERATION_REQUESTED';
ALTER TYPE public.news_publication_event_kind ADD VALUE 'AI_GENERATED';
ALTER TYPE public.news_publication_event_kind ADD VALUE 'AI_SUGGESTION_ACCEPTED';
