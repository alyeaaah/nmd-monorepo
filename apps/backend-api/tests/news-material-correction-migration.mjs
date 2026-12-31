// Apply the additive material-correction migration to a disposable older prefix.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import pg from "pg";
const url = new URL(process.env.DIRECT_URL);
assert.equal(url.hostname,"127.0.0.1");
assert.match(url.pathname,/^\/correct53_prefix_[a-z0-9_]+$/);
assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new pg.Client({connectionString:url.toString()});
await db.connect();
try {
  const id=(await db.query("INSERT INTO public.news(title,slug,publication_status,published_at) VALUES ('Historical synthetic story','synthetic-old-correction','PUBLISHED','2026-01-01T00:00:00Z') RETURNING id")).rows[0].id;
  await db.query("INSERT INTO public.news_revisions(news_id,version,status,title,updated_at) VALUES($1,1,'APPROVED','Initial historical story','2026-01-01T00:00:00Z'),($1,2,'DRAFT','Private proposed story','2026-01-02T00:00:00Z')",[id]);
  await db.query("UPDATE public.news SET live_revision_version=1 WHERE id=$1",[id]);
  await db.query(await readFile(new URL("../prisma/migrations/20261231080000_news_material_corrections/migration.sql",import.meta.url),"utf8"));
  const result=await db.query("SELECT version, status::text, material_correction,correction_note, title FROM public.news_revisions WHERE news_id=$1 ORDER BY version",[id]);
  assert.deepEqual(result.rows,[{version:1,status:"APPROVED",material_correction:false,correction_note:null,title:"Initial historical story"},{version:2,status:"DRAFT",material_correction:false,correction_note:null,title:"Private proposed story"}]);
  assert.equal((await db.query("SELECT live_revision_version,slug FROM public.news WHERE id=$1",[id])).rows[0].live_revision_version,1);
  await db.query("UPDATE public.news_revisions SET material_correction=true WHERE news_id=$1 AND version=2",[id]);
  await assert.rejects(db.query("UPDATE public.news_revisions SET status='SUBMITTED' WHERE news_id=$1 AND version=2",[id]),/chk_news_revision_correction_note/);
  await assert.rejects(db.query("UPDATE public.news_revisions SET correction_note=E'\\t\\n' WHERE news_id=$1 AND version=2",[id]),/chk_news_revision_correction_note/);
  await assert.rejects(db.query("UPDATE public.news_revisions SET material_correction=false,correction_note='Unmarked' WHERE news_id=$1 AND version=2",[id]),/chk_news_revision_correction_note/);
  await db.query("UPDATE public.news_revisions SET correction_note='Verified note',status='SUBMITTED' WHERE news_id=$1 AND version=2",[id]);
  console.log("PASS additive populated-prefix migration preserves old revision status/content/live pointer and does not fabricate notes");
  console.log("PASS database permits material private draft, enforces nonblank marked note for submitted/approved revision");
}finally{await db.end()}
