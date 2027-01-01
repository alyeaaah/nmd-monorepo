import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import bcrypt from "bcryptjs";
import { Client } from "pg";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { deriveNewsExcerpt } from "../src/lib/news-excerpt";
import { backfillNewsExcerpts } from "../src/lib/news-excerpt-backfill";
import { boundNewsExcerpt, NEWS_EXCERPT_MAX_LENGTH, newsListResponseSchema } from "@repo/shared-schema";

test("bounded plain-text excerpts prefer visible descriptions and sanitize stored HTML", () => {
  assert.equal(deriveNewsExcerpt("<p>Summary &amp; details</p><script>SECRET</script>", "<p>body</p>"), "Summary & details");
  assert.equal(deriveNewsExcerpt("<p>&nbsp;</p>", encodeURIComponent("<p>Legacy &amp; useful</p><p>Second paragraph</p><script>SECRET</script>")), "Legacy & useful Second paragraph");
  assert.equal(deriveNewsExcerpt(null,"<script>SECRET</script>"),"");
  assert.equal(deriveNewsExcerpt(null,null),"");
  const long=deriveNewsExcerpt(null,"<p>"+"🙂".repeat(400)+"</p>");
  assert.equal(long.length,NEWS_EXCERPT_MAX_LENGTH);
  assert.equal(Array.from(long).length,NEWS_EXCERPT_MAX_LENGTH/2);
  assert.equal(boundNewsExcerpt("a".repeat(319)+"🙂").length,319);
  assert.equal(boundNewsExcerpt("First\u0000second\nthird"),"First second third");
});

test("actual staff and public list projections remain bounded, private and content-free at the database", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t=>{
  const runtime=new URL(process.env.DATABASE_URL??"");
  const direct=new URL(process.env.DIRECT_URL??"");
  assert.equal(runtime.hostname,"127.0.0.1");
  assert.equal(direct.hostname,"127.0.0.1");
  assert.equal(runtime.pathname,direct.pathname);
  assert.equal(runtime.username,"app_role");
  const owner=new Client({connectionString:direct.toString()});
  await owner.connect();
  const origin="http://localhost:5173";
  const oldOrigins=[...env.CORS_ORIGINS],oldSecret=env.REVALIDATE_SECRET;
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  env.REVALIDATE_SECRET=undefined;
  const api=createApp().listen(0,"127.0.0.1");
  await new Promise<void>(r=>api.once("listening",r));
  const base="http://127.0.0.1:"+(api.address() as AddressInfo).port;
  t.after(async()=>{
    await owner.query("GRANT SELECT ON public.news,public.news_revisions TO app_role");
    await owner.end();
    api.close();
    env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...oldOrigins);
    env.REVALIDATE_SECRET=oldSecret;
    await prisma.$disconnect();
  });
  const suffix=randomUUID().slice(0,8);
  const writerRole=await fixtureRole("excerpt75-writer-"+suffix,["news.view","news.create","news.update"]);
  const editorRole=await fixtureRole("excerpt75-editor-"+suffix,["news.view","news.update","news.publish"]);
  const [writer,editor]=await Promise.all([fixtureUser([writerRole]),fixtureUser([editorRole])]);
  const password="synthetic-excerpt-password1",hash=await bcrypt.hash(password,4);
  await Promise.all([writer,editor].map(x=>prisma.user.update({where:{id:x.user.id},data:{passwordHash:hash,emailVerifiedAt:new Date()}})));
  async function http(path:string,method="GET",body?:unknown,cookie?:string){
    const r=await fetch(base+path,{method,headers:{Origin:origin,...(body?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});
    return {status:r.status,body:await r.json() as any,cookies:r.headers.getSetCookie()};
  }
  async function login(user:typeof writer.user){
    const r=await http("/api/v1/auth/login","POST",{email:user.email,password});
    assert.equal(r.status,200);
    return r.cookies.find(x=>x.startsWith("dx_session="))!.split(";")[0];
  }
  const w=await login(writer.user),e=await login(editor.user);
  const category=await prisma.newsCategory.create({data:{name:"Excerpt fixture "+suffix,slug:"excerpt-"+suffix,status:true}});
  const cat=String(category.id);
  const admin="/api/v1/admin/news",reader="/api/v1/public/news";
  const title="A excerpt "+suffix,summary="Approved summary "+suffix;
  const marker="PRIVATE_FULL_BODY_SENTINEL_"+suffix;
  const longBody="<p>Long article "+ "x".repeat(15000)+" "+marker+"</p><script>malicious()</script>";
  const made=await http(admin,"POST",{title,author:"Fixture writer",categoryId:cat,thumbnailUrl:"https://example.invalid/cover.png",thumbnailAltText:"Meaningful fixture cover",content:longBody,metaDescription:"<p>"+summary+"</p>"},w);
  assert.equal(made.status,201);
  const id=made.body.data.id as string;
  const edit=admin+"/"+id;
  assert.equal((await http(edit+"/submit","POST",{newsId:id,version:1},w)).status,200);
  assert.equal((await http(edit+"/approve","POST",{newsId:id,version:1},e)).status,200);
  const first=(await http(reader+"/"+id)).body.data;
  assert.ok(first.content.includes(marker)&&first.content.length>15000);
  assert.ok(!first.content.includes("<script>"));
  const originalTime=first.updatedAt;
  // Legacy imported approved revision intentionally lacks an excerpt and summary.
  const legacyBody=encodeURIComponent("<p>Legacy &amp; readable "+suffix+"</p><p>Next paragraph</p><script>NOT_EXCERPT</script>");
  const legacy=await prisma.news.create({data:{
    title:"B legacy "+suffix,slug:"excerpt-legacy-"+suffix,categoryId:category.id,
    content:legacyBody,publicationStatus:"PUBLISHED",publishedAt:new Date("2026-01-01T00:00:00Z"),
    revisions:{create:{version:1,status:"APPROVED",title:"B legacy "+suffix,categoryId:category.id,author:"Fixture reporter",content:legacyBody}},
  }});
  await prisma.news.update({where:{id:legacy.id},data:{liveRevisionVersion:1}});
  const legacyBefore=await prisma.newsRevision.findUniqueOrThrow({where:{newsId_version:{newsId:legacy.id,version:1}}});
  assert.equal(legacyBefore.excerpt,null);
  const list=(prefix=reader,cookie?:string)=>http(prefix+"?categoryId="+cat+"&sortBy=title&sortOrder=asc&page=1&pageSize=20","GET",undefined,cookie);
  const before=(await list()).body;
  assert.equal(before.meta.total,2);
  assert.deepEqual(before.data.map((x:any)=>x.id),[id,String(legacy.id)]);
  assert.equal(before.data[0].excerpt,summary);
  assert.equal(before.data[1].excerpt,""); // incomplete backfill degrades without reading body
  const dry=await backfillNewsExcerpts(false,1);
  assert.ok(dry.before>=1&&dry.updated===0&&dry.remaining===dry.before);
  const applied=await backfillNewsExcerpts(true,1);
  assert.ok(applied.updated>=1&&applied.remaining===0);
  assert.deepEqual(await backfillNewsExcerpts(true),{before:0,updated:0,remaining:0});
  const legacyAfter=await prisma.newsRevision.findUniqueOrThrow({where:{newsId_version:{newsId:legacy.id,version:1}}});
  assert.equal(legacyAfter.updatedAt.toISOString(),legacyBefore.updatedAt.toISOString());
  assert.deepEqual({...legacyAfter,excerpt:null},legacyBefore);
  assert.equal(legacyAfter.excerpt,"Legacy & readable "+suffix+" Next paragraph");
  // A draft edit must never override the approved public excerpt.
  const draftSummary="Private working summary "+suffix;
  const draftMarker="PRIVATE_DRAFT_ONLY_SENTINEL_"+suffix;
  assert.equal((await http(edit,"PATCH",{expectedRevisionVersion:1,metaDescription:draftSummary,content:"<p>Private proposal "+marker+" "+draftMarker+"</p>"},w)).status,200);
  assert.equal((await http(edit+"/approve","POST",{newsId:id,version:2},w)).status,403);
  assert.equal((await http(admin,"GET")).status,401);
  const logs:string[]=[];
  const methods=["log","info","debug","warn","error"] as const;
  for (const m of methods) t.mock.method(console,m,(...args:unknown[])=>logs.push(args.map(String).join(" ")));
  // Database-level negative capability test: SELECT on body columns is
  // explicitly unavailable to the runtime role during both real HTTP lists.
  // If Prisma accidentally uses an include/SELECT *, the request must fail.
  for (const table of ["news","news_revisions"]) {
    await owner.query("REVOKE SELECT ON public."+table+" FROM app_role");
    const cols=await owner.query<{column_name:string}>("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name<>'content'",[table]);
    const names=cols.rows.map(x=>'"'+x.column_name.replace(/"/g,'""')+'"').join(",");
    await owner.query("GRANT SELECT ("+names+") ON public."+table+" TO app_role");
  }
  try{
    const anon=await list(),staff=await list(admin,w);
    assert.equal(anon.status,200,"public query works without body SELECT");
    assert.equal(staff.status,200,"staff query works without body SELECT");
    assert.ok(newsListResponseSchema.safeParse(anon.body).success);
    assert.ok(newsListResponseSchema.safeParse(staff.body).success);
    assert.deepEqual(anon.body.data.map((x:any)=>x.id),before.data.map((x:any)=>x.id));
    assert.equal(anon.body.meta.total,2);
    assert.equal(anon.body.data[0].excerpt,summary);
    assert.equal(anon.body.data[0].updatedAt,originalTime);
    assert.equal(anon.body.data[1].excerpt,"Legacy & readable "+suffix+" Next paragraph");
    assert.equal(staff.body.data[0].excerpt,draftSummary);
    for(const item of [...anon.body.data,...staff.body.data]){
      assert.ok(!Object.hasOwn(item,"content"));
      assert.ok(item.excerpt.length<=NEWS_EXCERPT_MAX_LENGTH);
    }
    assert.ok(!JSON.stringify(anon.body).includes(marker));
    assert.ok(!JSON.stringify(staff.body).includes(marker));
    assert.ok(Buffer.byteLength(JSON.stringify(anon.body))<5000);
    const search=(q:string)=>http(reader+"?q="+encodeURIComponent(q)+"&categoryId="+cat);
    assert.equal((await search(summary)).body.meta.total,1);
    assert.equal((await search(draftSummary)).body.meta.total,0);
    // The approved body is now searchable via the bounded private index,
    // even while direct SELECT on body columns is denied. Working-only
    // content must not be indexed or projected in the list response.
    const bodyMatch=await search(marker);
    assert.equal(bodyMatch.status,200);
    assert.equal(bodyMatch.body.meta.total,1);
    assert.deepEqual(bodyMatch.body.data.map((x:any)=>x.id),[id]);
    assert.ok(!Object.hasOwn(bodyMatch.body.data[0],"content"));
    assert.ok(!JSON.stringify(bodyMatch.body).includes(marker));
    assert.equal((await search(draftMarker)).body.meta.total,0);
    assert.equal((await http(reader+"?pageSize=0")).status,400);
    assert.ok(!logs.join("\n").includes(marker));
    assert.ok(!logs.join("\n").includes("NOT_EXCERPT"));
    assert.ok(!logs.join("\n").includes(draftMarker));
  }finally{
    await owner.query("GRANT SELECT ON public.news,public.news_revisions TO app_role");
    t.mock.restoreAll();
  }
  assert.equal((await http(reader+"/"+id)).body.data.content,first.content);
  assert.equal((await http(reader+"/"+legacy.id)).body.data.content,legacyBody);
  const current=(await http(edit,"GET",undefined,w)).body.data;
  assert.ok(current.content.includes(marker)&&current.content.includes(draftMarker)&&current.liveSnapshot.content===first.content);
  console.log("PASS bounded lists under denied body-column SELECT, approved/working privacy, legacy backfill date/body parity, full detail and approved-body search without draft leakage");
});
