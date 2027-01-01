// Two-phase rehearsal for an exact populated 40-migration predecessor.
// Prepare BEFORE the new migration; verify AFTER normal prisma:migrate:deploy.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import pg from "pg";

const direct=new URL(process.env.DIRECT_URL??""),runtime=new URL(process.env.DATABASE_URL??"");
assert.equal(direct.hostname,"127.0.0.1");
assert.equal(runtime.hostname,"127.0.0.1");
assert.equal(direct.pathname,runtime.pathname);
assert.equal(direct.port,runtime.port);
assert.match(direct.pathname,/^\/excerpt75_prefix_[a-z0-9_]+$/);
assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const mode=process.argv[2];assert.ok(["prepare","verify"].includes(mode));
const db=new pg.Client({connectionString:direct.toString()});
const slug="excerpt75-prior-revision-fixture";
const legacy=encodeURIComponent("<p>Legacy &amp; useful text</p><p>Meaningful second sentence.</p><script>Do not expose this</script>");
const working="<p>Private draft body</p>";
const date="2026-12-01T00:00:00.000Z";
await db.connect();
async function cli(flag,expected=0) {
  const r=spawnSync(process.execPath,["--import","tsx","scripts/backfill-news-excerpts.ts",...(flag?[flag]:[])],{env:process.env,encoding:"utf8",cwd:new URL("..",import.meta.url)});
  assert.equal(r.status,expected,"backfill CLI status");
  return JSON.parse(r.stdout.trim().split("\n").at(-1));
}
try{
  if(mode==="prepare"){
    const column=await db.query("SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='news_revisions' AND column_name='excerpt'");
    assert.equal(column.rowCount,0,"must be the old schema");
    const id=(await db.query("INSERT INTO public.news(title,slug,publication_status,published_at,created_at,updated_at) VALUES('Legacy excerpt fixture',$1,'PUBLISHED',$2,$2,$2) RETURNING id",[slug,date])).rows[0].id;
    await db.query("INSERT INTO public.news_revisions(news_id,version,status,title,content,meta_description,created_at,updated_at) VALUES($1,1,'APPROVED','Legacy approved',$2,NULL,$4,$4),($1,2,'DRAFT','Private working',$3,'Working description',$4,$4)",[id,legacy,working,date]);
    await db.query("UPDATE public.news SET live_revision_version=1 WHERE id=$1",[id]);
    console.log("PASS prepared two synthetic prior-version revisions");
  }else{
    const id=(await db.query("SELECT id FROM public.news WHERE slug=$1",[slug])).rows[0].id;
    const rows=async()=>(await db.query("SELECT version,status::text,title,content,meta_description,created_at,updated_at,excerpt FROM public.news_revisions WHERE news_id=$1 ORDER BY version",[id])).rows;
    const before=await rows();
    assert.equal(before.length,2);
    assert.deepEqual(before.map(x=>x.excerpt),[null,null]);
    assert.equal(before[0].content,legacy);assert.equal(before[1].content,working);
    assert.deepEqual(await cli(undefined),{mode:"dry-run",before:2,updated:0,remaining:2});
    assert.deepEqual(await cli("--check",1),{mode:"--check",before:2,updated:0,remaining:2});
    assert.deepEqual(await rows(),before);
    assert.deepEqual(await cli("--apply"),{mode:"--apply",before:2,updated:2,remaining:0});
    const after=await rows();
    assert.deepEqual(after.map(x=>x.excerpt),["Legacy & useful text Meaningful second sentence.","Working description"]);
    assert.deepEqual(after.map(x=>({...x,excerpt:null})),before);
    assert.equal((await db.query("SELECT live_revision_version FROM public.news WHERE id=$1",[id])).rows[0].live_revision_version,1);
    assert.deepEqual(await cli("--apply"),{mode:"--apply",before:0,updated:0,remaining:0});
    assert.deepEqual(await cli("--check"),{mode:"--check",before:0,updated:0,remaining:0});
    console.log("PASS populated-prefix migration, dry/check rejection, exact backfill parity, idempotent apply and ready gate");
  }
}finally{await db.end();}
