// Run against an isolated database already migrated through the previous
// checkout. Apply only this new migration with the migration owner.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import pg from "pg";
const url = new URL(process.env.DIRECT_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.match(url.pathname, /^\/history52_prefix_[a-z0-9_]+$/);
assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db = new pg.Client({connectionString: url.toString()});
await db.connect();
try {
  assert.equal((await db.query("SELECT to_regclass('public.news_publication_events') AS table_name")).rows[0].table_name,null);
  const id = (await db.query("INSERT INTO public.news(title, slug) VALUES ('Synthetic prior article','synthetic-prior-history') RETURNING id")).rows[0].id;
  await db.query("INSERT INTO public.news_revisions (news_id,version,status,title) VALUES ($1,1,'RETURNED','Old return'),($1,2,'APPROVED','Old approval'),($1,3,'SUBMITTED','No old event')",[id]);
  const actor=randomUUID(), returnedAt="2026-01-01T00:00:00.123456Z", approvedAt="2026-01-02T00:00:00.123457Z";
  await db.query("INSERT INTO public.news_review_decisions (news_id,version,outcome,actor_id,reason,decided_at) VALUES ($1,1,'RETURNED',$2,'Private prior feedback',$3),($1,2,'APPROVED',$2,NULL,$4)",[id,actor,returnedAt,approvedAt]);
  await db.query(await readFile(new URL("../prisma/migrations/20261231070000_news_publication_history/migration.sql",import.meta.url),"utf8"));
  const result=await db.query("SELECT version, kind::text, actor_kind::text, actor_id, feedback, to_char(occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS.US') AS at FROM public.news_publication_events ORDER BY occurred_at,id");
  assert.deepEqual(result.rows,[
    {version:1,kind:"RETURNED",actor_kind:"HUMAN_REVIEWER",actor_id:actor,feedback:"Private prior feedback",at:"2026-01-01 00:00:00.123456"},
    {version:2,kind:"APPROVED",actor_kind:"HUMAN_REVIEWER",actor_id:actor,feedback:null,at:"2026-01-02 00:00:00.123457"},
  ]);
  console.log("PASS populated prefix migration preserves only known decisions/actor UUID/microseconds/private feedback; no fictional events");
  for (const sql of [
    "UPDATE public.news_publication_events SET feedback='changed' WHERE version=1",
    "DELETE FROM public.news_publication_events WHERE version=1",
    "TRUNCATE public.news_publication_events",
  ]) await assert.rejects(db.query(sql), /Publication history is immutable/);
  console.log("PASS owner UPDATE, DELETE and TRUNCATE blocked by immutable audit triggers");
  const flags = await db.query(`SELECT rolname,
    has_table_privilege(rolname, 'public.news_publication_events', 'SELECT') AS sel,
    has_table_privilege(rolname, 'public.news_publication_events', 'INSERT') AS ins,
    has_table_privilege(rolname, 'public.news_publication_events', 'UPDATE') AS upd,
    has_table_privilege(rolname, 'public.news_publication_events', 'DELETE') AS del,
    has_table_privilege(rolname, 'public.news_publication_events', 'TRUNCATE') AS trunc
    FROM pg_roles WHERE rolname IN ('app_role','anon','authenticated') ORDER BY rolname`);
  assert.ok(flags.rows.some(r=>r.rolname==="app_role"));
  for(const r of flags.rows) assert.deepEqual([r.sel,r.ins,r.upd,r.del,r.trunc],r.rolname==="app_role"?[true,true,false,false,false]:[false,false,false,false,false]);
  const rls=await db.query("SELECT relrowsecurity FROM pg_class WHERE oid='public.news_publication_events'::regclass");
  assert.equal(rls.rows[0].relrowsecurity,true);
  console.log("PASS private runtime SELECT/INSERT only, public roles no access; RLS enabled");
}finally{await db.end()}
