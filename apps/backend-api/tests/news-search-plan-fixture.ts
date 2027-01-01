// Disposable PostgreSQL representative query-plan fixture only; never hosted.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
async function main(){
  const direct=new URL(process.env.DIRECT_URL??""),runtime=new URL(process.env.DATABASE_URL??"");
  assert.equal(process.env.NODE_ENV,"test");
  assert.equal(direct.hostname,"127.0.0.1");assert.equal(runtime.hostname,"127.0.0.1");
  assert.match(direct.pathname,/^\/issue85_[a-z0-9_]+$/);assert.equal(direct.pathname,runtime.pathname);
  const owner=new Client({connectionString:direct.toString()}),app=new Client({connectionString:runtime.toString()});
  await owner.connect();await app.connect();
  try{
    const tag=randomUUID().slice(0,8),rare="rare"+tag;
    const {rows:[category]}=await owner.query("INSERT INTO public.news_categories(name,slug) VALUES ($1,$2) RETURNING id",["Synthetic search plan "+tag,"search-plan-"+tag]);
    const {rowCount}=await owner.query(`
      WITH stories AS (
        INSERT INTO public.news(title,slug,author,category_id,publication_status)
        SELECT 'Synthetic plan article '||i, 'search-plan-'||$1||'-'||i,'Fixture editor',$2,'DRAFT'
        FROM generate_series(1,5000) i RETURNING id,title,category_id
      )
      INSERT INTO public.news_revisions(news_id,version,status,baseline_import,title,author,category_id,content)
      SELECT id,1,'APPROVED',true,title,'Fixture editor',category_id,
        '<p>'||repeat('berita ekonomi lingkungan dan transportasi publik ',12)||CASE WHEN id%701=0 THEN $3 ELSE 'common' END||'</p>'
      FROM stories`,[tag,category.id,rare]);
    assert.equal(rowCount,5000);
    await owner.query("UPDATE public.news SET publication_status='PUBLISHED',live_revision_version=1,published_at=clock_timestamp() WHERE slug LIKE $1",["search-plan-"+tag+"-%"]);
    await owner.query("VACUUM (ANALYZE) public.news_public_search");await owner.query("ANALYZE public.news");await owner.query("ANALYZE public.news_revisions");
    const sql=`SELECT n.id FROM public.news_public_search s
       JOIN public.news n ON n.id=s.news_id AND n.live_revision_version=s.version
       JOIN public.news_revisions r ON r.news_id=s.news_id AND r.version=s.version
       WHERE s.document@@plainto_tsquery('pg_catalog.simple',public.nmdc_search_fold($1))
       AND n.deleted_at IS NULL AND n.publication_status='PUBLISHED' AND r.status='APPROVED'
       ORDER BY n.published_at DESC,n.created_at DESC,n.id DESC LIMIT 20`;
    const result=await app.query(sql,[rare]);assert.ok(result.rowCount&&result.rowCount>=6&&result.rowCount<=8);
    const indexed=(await app.query("EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) "+sql,[rare])).rows[0]["QUERY PLAN"][0];
    const walk=(node:any):string[]=>[node["Index Name"]??node["Node Type"],...(node.Plans??[]).flatMap(walk)];
    const indexedNodes=walk(indexed.Plan);assert.ok(indexedNodes.includes("idx_news_public_search_document"),JSON.stringify(indexedNodes));
    await app.query("BEGIN");
    try{
      await app.query("SET LOCAL enable_bitmapscan=off");await app.query("SET LOCAL enable_indexscan=off");await app.query("SET LOCAL enable_indexonlyscan=off");
      const scan=(await app.query("EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) "+sql,[rare])).rows[0]["QUERY PLAN"][0];
      const scanNodes=walk(scan.Plan);
      console.log(JSON.stringify({fixtureStories:5000,matched:result.rowCount,indexedNodes,scanNodes,
        indexedExecutionMs:indexed["Execution Time"],scanExecutionMs:scan["Execution Time"],
        indexedBuffers:indexed.Plan["Shared Hit Blocks"]+indexed.Plan["Shared Read Blocks"],
        scanBuffers:scan.Plan["Shared Hit Blocks"]+scan.Plan["Shared Read Blocks"]}));
    }finally{await app.query("ROLLBACK");}
  }finally{await app.end();await owner.end();}
}
void main().catch(error=>{console.error(error instanceof Error?error.message:"fixture failure");process.exitCode=1});
