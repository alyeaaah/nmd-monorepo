import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { signSession } from "../src/modules/v1/auth/session";
import { fixtureRole,fixtureUser } from "./rbac.fixtures";

test("body search indexes only approved live revision, decodes accents and preserves filters and bounded results",{
  skip:process.env.RBAC_TEST_DATABASE!=="1",
},async t=>{
  const db=new URL(process.env.DATABASE_URL!);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/(?:issue85_[a-z0-9_]+|catalog67_[a-f0-9]{10}_suite)$/);
  const origin="http://localhost:5173",old=[...env.CORS_ORIGINS];env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  const api=createApp().listen(0,"127.0.0.1");await new Promise<void>(resolve=>api.once("listening",resolve));
  t.after(async()=>{api.close();env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...old);await prisma.$disconnect();});
  const base="http://127.0.0.1:"+(api.address() as AddressInfo).port,tag=randomUUID().slice(0,8),marker="needle"+tag;
  const writer=await fixtureUser([await fixtureRole("search-writer-"+tag,["news.view","news.create","news.update"])]);
  const editor=await fixtureUser([await fixtureRole("search-editor-"+tag,["news.view","news.create","news.update","news.publish"])]);
  const wc="dx_session="+signSession(writer.user,true),ec="dx_session="+signSession(editor.user,true);
  const a=await prisma.newsCategory.create({data:{name:"Search A "+tag,slug:"search-a-"+tag}});
  const b=await prisma.newsCategory.create({data:{name:"Search B "+tag,slug:"search-b-"+tag}});
  const admin="/api/v1/admin/news",pub="/api/v1/public/news";
  async function req(path:string,method="GET",data?:unknown,cookie?:string){
    const r=await fetch(base+path,{method,headers:{Origin:origin,...(data?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});
    return {status:r.status,body:await r.json(),headers:r.headers};
  }
  const payload={author:"Synthetic author",thumbnailUrl:"https://example.invalid/cover.jpg",thumbnailAltText:"Synthetic cover",metaDescription:"Neutral summary"};
  const articleBody=`<p>Café angkutan hijau ${marker}. 100% valid.</p><a href="https://example.invalid/privateattr${tag}">Visible reference</a><p>Long body ${"filler ".repeat(120)}</p>`;
  async function make(label:string,categoryId:bigint,content:string,publish:boolean) {
    const r=await req(admin,"POST",{...payload,title:label+" "+tag,categoryId:String(categoryId),content},wc);
    assert.equal(r.status,201,JSON.stringify(r.body));const id=r.body.data.id;
    if(publish){assert.equal((await req(admin+"/"+id+"/submit","POST",{newsId:id,version:1},wc)).status,200);assert.equal((await req(admin+"/"+id+"/approve","POST",{newsId:id,version:1},ec)).status,200);}
    return r.body.data;
  }
  const one=await make("A",a.id,encodeURIComponent(articleBody),true),two=await make("B",a.id,articleBody,true),
    sibling=await make("C",b.id,articleBody,true),draft=await make("Draft",a.id,articleBody,false);
  async function search(q:string,page=1,categoryId?:bigint,sortBy="publishedAt",sortOrder="desc"){
    const params=new URLSearchParams({q,page:String(page),pageSize:"1",sortBy,sortOrder});
    if(categoryId!==undefined)params.set("categoryId",String(categoryId));
    const r=await req(pub+"?"+params);assert.equal(r.status,200,JSON.stringify(r.body));assert.match(r.headers.get("cache-control")??"",/no-store/);return r.body;
  }
  const page1=await search("cafe, angkutan hijau "+marker,1,a.id),page2=await search("CAFÉ "+marker,2,a.id);
  assert.equal(page1.meta.total,2);assert.equal(page2.meta.total,2);
  assert.deepEqual(new Set([page1.data[0].id,page2.data[0].id]),new Set([one.id,two.id]));
  assert.equal((await search(marker,3,a.id)).data.length,0);
  assert.equal((await search(marker)).meta.total,3);
  assert.equal((await search("!!!")).meta.total,0);
  assert.equal((await search("privateattr"+tag)).meta.total,0,"HTML attribute isn't searchable");
  assert.equal((await search("' OR 1=1 -- "+tag)).meta.total,0);
  assert.equal((await search(marker,1,a.id,"title","asc")).data[0].id,one.id);
  const result=page1.data[0];assert.ok(result.excerpt.length<=320);
  for(const field of ["content","document","searchText","liveSnapshot","topicIds","authorUserId"])assert.equal(result[field],undefined);
  assert.ok(JSON.stringify(result).length<2500);
  assert.equal((await req(pub+"?q="+marker+"&page=10001")).status,400);
  assert.equal((await req(pub+"?q="+"x".repeat(129))).status,400);
  const privateMarker="private"+tag;
  const edit=await req(admin+"/"+one.id,"PATCH",{expectedRevisionVersion:1,content:encodeURIComponent("<p>"+privateMarker+"</p>")},wc);
  assert.equal(edit.status,200);assert.equal((await search(privateMarker)).meta.total,0);assert.equal((await search(marker)).meta.total,3);
  assert.equal((await req(admin+"/"+one.id+"/submit","POST",{newsId:one.id,version:2},wc)).status,200);
  assert.equal((await req(admin+"/"+one.id+"/approve","POST",{newsId:one.id,version:2},ec)).status,200);
  assert.equal((await search(privateMarker)).meta.total,1);assert.equal((await search(marker)).meta.total,2);
  const withdraw=await req(admin+"/"+one.id+"/withdraw","POST",{newsId:one.id,expectedRevisionVersion:2,expectedLiveRevisionVersion:2},ec);
  assert.equal(withdraw.status,200);assert.equal((await search(privateMarker)).meta.total,0);
  assert.equal((await req(pub+"/"+one.id)).status,404);
  const indexed=await prisma.$queryRaw<{news_id:bigint;version:number}[]>`SELECT news_id,version FROM public.news_public_search WHERE news_id IN (${BigInt(one.id)},${BigInt(two.id)},${BigInt(sibling.id)},${BigInt(draft.id)}) ORDER BY news_id`;
  assert.deepEqual(new Set(indexed.map(row=>String(row.news_id))),new Set([two.id,sibling.id]));assert.ok(indexed.every(row=>row.version===1));

  const [normal]=await prisma.$queryRaw<{raw:string;encoded:string;malformed:string;numeric:string;literal:string}[]>`
    SELECT public.nmdc_search_visible_text('<p>Café &amp; angkutan</p>') AS raw,
      public.nmdc_search_visible_text('%3Cp%3ECaf%C3%A9%20%26amp%3B%20angkutan%3C%2Fp%3E') AS encoded,
      public.nmdc_search_decode_uri('%00') AS malformed,
      public.nmdc_search_visible_text('<p>Caf&#xE9; transport</p>') AS numeric,
      public.nmdc_search_decode_uri('<p>100% valid</p>') AS literal
  `;
  assert.equal(normal.raw,normal.encoded);assert.match(normal.numeric,/cafe transport/);
  assert.equal(normal.malformed,"%00");assert.equal(normal.literal,"<p>100% valid</p>");
});
