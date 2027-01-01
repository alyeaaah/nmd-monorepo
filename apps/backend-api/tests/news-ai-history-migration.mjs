// Two-phase synthetic prefix rehearsal; never run against a live database.
// Prepare before the two additive AI history migrations, verify afterwards.
import assert from "node:assert/strict";
import pg from "pg";
const direct=new URL(process.env.DIRECT_URL??"");
assert.equal(direct.hostname,"127.0.0.1");
assert.match(direct.pathname,/^\/history52_prefix_[a-z0-9_]+$/);
assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const mode=process.argv[2];assert.ok(["prepare","verify"].includes(mode));
const c=new pg.Client({connectionString:direct.toString()});
const slug="history52-prefix-fixture";
const date="2026-12-31T00:00:00.000Z", accepted="2026-12-31T00:05:00.000Z", expires="2026-12-31T01:00:00.000Z";
await c.connect();
try{
  if(mode==="prepare"){
    const schema=await c.query("SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='news_publication_events' AND column_name='ai_generation_id'");
    assert.equal(schema.rowCount,0);
    const actor=(await c.query("INSERT INTO public.users(email,name) VALUES('history52-fixture@example.invalid','Synthetic history staff') RETURNING id")).rows[0].id;
    const id=(await c.query("INSERT INTO public.news(title,slug,publication_status,published_at,created_at,updated_at) VALUES('History fixture',$1,'PUBLISHED',$2,$2,$2) RETURNING id",[slug,date])).rows[0].id;
    await c.query("INSERT INTO public.news_revisions(news_id,version,status,title,content,created_at,updated_at) VALUES($1,1,'APPROVED','Prior human story','<p>Prior story</p>',$2,$2),($1,2,'DRAFT','Private accepted fixture','<p>Private marker</p>',$2,$2)",[id,date]);
    await c.query("UPDATE public.news SET live_revision_version=1 WHERE id=$1",[id]);
    await c.query("INSERT INTO public.news_publication_events(news_id,version,kind,actor_kind,actor_id,occurred_at) VALUES($1,1,'APPROVED','HUMAN_REVIEWER',$2,$3)",[id,actor,date]);
    await c.query(`INSERT INTO public.news_ai_generations(news_id,base_version,requester_id,provider,model,template_version,request_id,outcome,created_at,expires_at,accepted_version,accepted_at,accepted_fields)
      VALUES($1,1,$2,'fake','fixture','1','accepted-history52','ACCEPTED',$3,$4,2,$5,ARRAY['title']),
      ($1,1,NULL,'fake','fixture','1','discarded-history52','DISCARDED',$3,$4,NULL,NULL,'{}')`,[id,actor,date,expires,accepted]);
    console.log("PASS prepared existing human event and historical accepted/discarded generations");
  } else{
    const id=(await c.query("SELECT id FROM public.news WHERE slug=$1",[slug])).rows[0].id;
    const rows=(await c.query(`SELECT e.kind::text,e.version,e.actor_kind::text "actorKind",e.actor_id "actorId",e.occurred_at "at",g.request_id "requestId",g.created_at "createdAt",g.accepted_at "acceptedAt",g.requester_id "requesterId"
      FROM public.news_publication_events e LEFT JOIN public.news_ai_generations g ON g.id=e.ai_generation_id WHERE e.news_id=$1 ORDER BY e.occurred_at,e.id`,[id])).rows;
    assert.equal(rows.length,4);
    const original=rows.find(r=>r.kind==="APPROVED");
    assert.equal(original.version,1);assert.equal(original.actorKind,"HUMAN_REVIEWER");assert.equal(original.at.toISOString(),date);assert.equal(original.requestId,null);
    const requests=rows.filter(r=>r.kind==="AI_GENERATION_REQUESTED");
    assert.equal(requests.length,2);for(const r of requests){assert.equal(r.at.toISOString(),r.createdAt.toISOString());assert.equal(r.version,1);assert.equal(r.actorId,r.requesterId);}
    assert.equal(requests.find(r=>r.requestId==="discarded-history52").actorKind,"UNKNOWN");
    const applied=rows.find(r=>r.kind==="AI_SUGGESTION_ACCEPTED");assert.equal(applied.version,2);assert.equal(applied.at.toISOString(),applied.acceptedAt.toISOString());assert.equal(applied.actorId,original.actorId);
    assert.ok(!rows.some(r=>r.kind==="AI_GENERATED"));
    assert.equal((await c.query("SELECT live_revision_version FROM public.news WHERE id=$1",[id])).rows[0].live_revision_version,1);
    const acl=await c.query(`SELECT relrowsecurity,has_table_privilege('app_role',oid,'SELECT') s,has_table_privilege('app_role',oid,'INSERT') i,has_table_privilege('app_role',oid,'UPDATE') u,has_table_privilege('app_role',oid,'DELETE') d FROM pg_class WHERE oid='public.news_publication_events'::regclass`);
    assert.deepEqual(acl.rows[0],{relrowsecurity:true,s:true,i:true,u:false,d:false});
    console.log("PASS exact historical requests/acceptance, no fabricated completion, human audit unchanged and narrow RLS grants retained");
  }
}finally{await c.end();}
