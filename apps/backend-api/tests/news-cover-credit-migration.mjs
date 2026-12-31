// Apply only the new additive migration to a populated local prior prefix.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import pg from "pg";
const url=new URL(process.env.DIRECT_URL);
assert.equal(url.hostname,"127.0.0.1");
assert.match(url.pathname,/^\/cover13_prefix_[a-z0-9_]+$/);
assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new pg.Client({connectionString:url.toString()});
await db.connect();
try {
  const id=(await db.query("INSERT INTO public.news(title,slug,publication_status,published_at) VALUES('Legacy fixture','legacy-cover-credit','PUBLISHED','2026-01-01T00:00:00Z') RETURNING id")).rows[0].id;
  await db.query("INSERT INTO public.news_revisions(news_id,version,status,title,thumbnail_url,thumbnail_alt_text) VALUES($1,1,'APPROVED','Legacy approved','https://example.test/legacy.jpg',NULL),($1,2,'DRAFT','Private draft','https://example.test/draft.jpg','Existing draft alt')",[id]);
  await db.query("UPDATE public.news SET live_revision_version=1 WHERE id=$1",[id]);
  await db.query(await readFile(new URL("../prisma/migrations/20261231100000_news_cover_credit/migration.sql",import.meta.url),"utf8"));
  const result=await db.query("SELECT version,status::text,title,thumbnail_url,thumbnail_alt_text,thumbnail_credit FROM public.news_revisions WHERE news_id=$1 ORDER BY version",[id]);
  assert.deepEqual(result.rows,[
    {version:1,status:"APPROVED",title:"Legacy approved",thumbnail_url:"https://example.test/legacy.jpg",thumbnail_alt_text:null,thumbnail_credit:null},
    {version:2,status:"DRAFT",title:"Private draft",thumbnail_url:"https://example.test/draft.jpg",thumbnail_alt_text:"Existing draft alt",thumbnail_credit:null},
  ]);
  assert.equal((await db.query("SELECT live_revision_version FROM public.news WHERE id=$1",[id])).rows[0].live_revision_version,1);
  await db.query("UPDATE public.news_revisions SET thumbnail_credit='Fixture credit' WHERE news_id=$1 AND version=2",[id]);
  assert.equal((await db.query("SELECT thumbnail_credit FROM public.news_revisions WHERE news_id=$1 AND version=2",[id])).rows[0].thumbnail_credit,"Fixture credit");
  console.log("PASS populated prefix preserves approved/working revisions, URLs, existing alt, live pointer and null historical credits");
  console.log("PASS nullable cover credit can be captured on the working revision");
}finally{await db.end()}
