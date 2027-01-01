-- PostgreSQL enum additions must commit before a new value can be used.
ALTER TYPE public.news_publication_actor_kind ADD VALUE 'SCHEDULER';
