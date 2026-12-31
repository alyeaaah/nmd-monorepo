import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Client } from "pg";

const url = new URL(process.env.DIRECT_URL);
assert.equal(url.hostname,"127.0.0.1");
assert.match(url.pathname,/^\/slug45_[a-z0-9_]+$/);
assert.equal(process.env.SLUG_MIGRATION_TEST_DATABASE,"1","must be explicitly enabled on a disposable fixture database");
const client = new Client({connectionString:url.href});
const preview=await readFile(new URL("../scripts/news-numeric-slug-preview.sql",import.meta.url),"utf8");
const migration=await readFile(new URL("../prisma/migrations/20261231060000_reserve_numeric_news_slugs/migration.sql",import.meta.url),"utf8");
const rows=async()=> (await client.query(`SELECT id::text, slug, live_revision_version, publication_status::text,
  created_at::text, updated_at::text, published_at::text, deleted_at::text FROM public.news
  WHERE id IN (2026,2401,2402,2403,2404,2405,2406) ORDER BY id`)).rows;
const revisions=async()=>(await client.query(`SELECT news_id::text, version, status::text,title,created_at::text,updated_at::text
  FROM public.news_revisions WHERE news_id IN (2026,2401,2402,2403,2404,2405,2406) ORDER BY news_id,version`)).rows;
const lead=async()=>(await client.query("SELECT news_id::text FROM public.homepage_lead WHERE id=1")).rows;
await client.connect();
try {
  if(process.argv[2]==="prepare") {
    await client.query(`INSERT INTO public.news (id,title,slug,publication_status,created_at,updated_at,published_at,deleted_at)
      VALUES (2026,'Independent ID','independent-id-2026','PUBLISHED','2026-01-01','2026-01-02','2026-01-02',NULL),
      (2401,'Ambiguous numeric','2026','PUBLISHED','2026-01-01','2026-01-02','2026-01-02',NULL),
      (2402,'Leading zeros','0002026','DRAFT','2026-01-01','2026-01-02',NULL,NULL),
      (2403,'Prefixed collision','article-2026','DRAFT','2026-01-01','2026-01-02',NULL,NULL),
      (2404,'Deleted old numeric','99','DRAFT','2026-01-01','2026-01-02',NULL,'2026-01-03'),
      (2405,'Long numeric one',repeat('8',172)||'1','DRAFT','2026-01-01','2026-01-02',NULL,NULL),
      (2406,'Long numeric two',repeat('8',172)||'2','DRAFT','2026-01-01','2026-01-02',NULL,NULL)
    `);
    await client.query(`INSERT INTO public.news_revisions(news_id,version,status,baseline_import,title,created_at,updated_at)
      SELECT id,1,CASE WHEN publication_status='PUBLISHED' THEN 'APPROVED'::public.news_revision_status ELSE 'DRAFT' END,true,title,created_at,updated_at FROM public.news WHERE id IN(2026,2401,2402,2403,2404,2405,2406);
      UPDATE public.news SET live_revision_version=1 WHERE id IN(2026,2401);
      INSERT INTO public.homepage_lead(id,news_id) VALUES (1,2401);
    `);
    const inventory=(await client.query(preview)).rows;
    console.log("Synthetic pre-migration dry-run mapping:", JSON.stringify(inventory));
    assert.equal(inventory.find(r=>r.id==="2401").numeric_id_owner,"2026");
    assert.deepEqual(inventory.find(r=>r.id==="2401").collision_ids,["2403"]);
    assert.deepEqual(inventory.find(r=>r.id==="2405").collision_ids,["2406"]);
    assert.deepEqual(inventory.find(r=>r.id==="2406").collision_ids,["2405"]);
    assert.equal(inventory.find(r=>r.id==="2404").proposed_slug,null);
    const before=await rows(), revBefore=await revisions();
    await assert.rejects(client.query(migration),/Numeric news slug collision/);
    await client.query("ROLLBACK");
    assert.deepEqual(await rows(),before);assert.deepEqual(await revisions(),revBefore);
    assert.deepEqual(await lead(),[{news_id:"2401"}]);
    console.log("PASS collision and truncated collision abort transaction before write; live pointer/revisions/lead unchanged");
    // Explicitly reviewed mapping in synthetic test only. No real data touched.
    await client.query("UPDATE public.news SET slug='reviewed-collision-slug' WHERE id=2403");
    await client.query("UPDATE public.news SET slug='reviewed-long-slug' WHERE id=2406");
    const afterReview=(await client.query(preview)).rows;
    assert.ok(afterReview.every(r=>r.collision_ids.length===0));
    console.log("Synthetic reviewed collision-free preview:",JSON.stringify(afterReview));
  } else if(process.argv[2]==="verify") {
    const result=await rows(), rev=await revisions();
    assert.deepEqual(result.map(r=>[r.id,r.slug]),[
      ["2026","independent-id-2026"],["2401","article-2026"],["2402","article-0002026"],
      ["2403","reviewed-collision-slug"],["2404","99"],["2405","article-"+"8".repeat(172)],["2406","reviewed-long-slug"]]);
    assert.deepEqual(result.filter(r=>r.live_revision_version).map(r=>[r.id,r.live_revision_version]),[["2026",1],["2401",1]]);
    assert.ok(result.every(r=>r.created_at.startsWith("2026-01-01")&&r.updated_at.startsWith("2026-01-02")));
    assert.deepEqual(await lead(),[{news_id:"2401"}]);
    const remain=(await client.query(preview)).rows;
    assert.deepEqual(remain.map(r=>[r.id,r.deleted]),[["2404",true]]);
    await client.query(migration);
    assert.deepEqual(await rows(),result);assert.deepEqual(await revisions(),rev);
    assert.deepEqual(await lead(),[{news_id:"2401"}]);
    await assert.rejects(client.query("INSERT INTO public.news(title,slug) VALUES ('bad','123')"),/news_slug_not_numeric_live/);
    console.log("PASS prior-prefix populated migration, IDs, dates, approved revision and lead preserved; deleted row retained; rerun safe and new numeric slug refused");
  } else throw new Error("prepare or verify required");
} finally {await client.end();}
