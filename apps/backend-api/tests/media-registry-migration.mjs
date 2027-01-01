// Populated prior prefix: this script applies the new migration once to a
// guarded disposable DB. Exact historical content is never rewritten.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import pg from "pg";
const url=new URL(process.env.DIRECT_URL);
assert.equal(url.hostname,"127.0.0.1");
assert.match(url.pathname,/^\/media55_prefix_[a-z0-9_]+$/);
assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new pg.Client({connectionString:url.toString()});
await db.connect();
try {
  const id=(await db.query("INSERT INTO public.news(title,slug,publication_status,published_at) VALUES('Media legacy fixture','media-legacy-fixture','PUBLISHED','2026-01-01T00:00:00Z') RETURNING id")).rows[0].id;
  await db.query("INSERT INTO public.news_revisions(news_id,version,status,title,thumbnail_url,thumbnail_public_id,thumbnail_alt_text,thumbnail_credit,gallery,content) VALUES($1,1,'APPROVED','Approved old','https://legacy.invalid/cover.jpg','legacy-id',NULL,NULL,$2::jsonb,$3),($1,2,'DRAFT','Working version','https://legacy.invalid/draft.jpg',NULL,'Draft alt','Draft credit','[]',$4)",[
    id,JSON.stringify([{url:"https://legacy.invalid/gallery.jpg",altText:"Gallery",caption:"Caption",credit:"Credit"}]),
    encodeURIComponent('<p>Published<img src="https://legacy.invalid/inline.jpg" alt="Legacy inline"></p>'),
    '<p>Working<img src="https://legacy.invalid/inline.jpg" alt="Working inline"></p>',
  ]);
  await db.query("UPDATE public.news SET live_revision_version=1 WHERE id=$1",[id]);
  const before=(await db.query("SELECT version,status::text,title,thumbnail_url,thumbnail_public_id,thumbnail_alt_text,thumbnail_credit,gallery,content FROM public.news_revisions WHERE news_id=$1 ORDER BY version",[id])).rows;
  await db.query(await readFile(new URL("../prisma/migrations/20261231110000_editorial_media_registry/migration.sql",import.meta.url),"utf8"));
  assert.deepEqual((await db.query("SELECT version,status::text,title,thumbnail_url,thumbnail_public_id,thumbnail_alt_text,thumbnail_credit,gallery,content FROM public.news_revisions WHERE news_id=$1 ORDER BY version",[id])).rows,before);
  assert.equal((await db.query("SELECT live_revision_version FROM public.news WHERE id=$1",[id])).rows[0].live_revision_version,1);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM public.news_revisions WHERE NOT media_references_indexed")).rows[0].n,2);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM public.media_assets")).rows[0].n,0);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM public.news_media_references")).rows[0].n,0);
  console.log("PASS populated prior prefix preserves approved and working article/cover/credit/content and live pointer; no invented registry assets");
}finally{await db.end()}
