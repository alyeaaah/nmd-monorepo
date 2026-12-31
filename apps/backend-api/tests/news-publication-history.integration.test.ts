import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import bcrypt from "bcryptjs";
import { newsHistoryResponseSchema } from "@repo/shared-schema";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

test("publication history is immutable, private, exact, and transactionally ordered", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  assert.equal(new URL(process.env.DATABASE_URL ?? "").hostname, "127.0.0.1");
  const origin = "http://localhost:5173", oldOrigins = [...env.CORS_ORIGINS];
  env.CORS_ORIGINS.splice(0, env.CORS_ORIGINS.length, origin);
  const api = createApp().listen(0, "127.0.0.1");
  await new Promise<void>(resolve => api.once("listening", resolve));
  t.after(async () => { api.close(); env.CORS_ORIGINS.splice(0, env.CORS_ORIGINS.length, ...oldOrigins); await prisma.$disconnect(); });
  const base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  const request = async (path: string, method = "GET", data?: unknown, cookie?: string, token?: string) => {
    const res = await fetch(base + path, { method, headers: {
      Origin: origin, ...(data ? {"Content-Type":"application/json"} : {}),
      ...(cookie ? {Cookie:cookie}:{}), ...(token ? {Authorization:"Bearer "+token}:{}),
    }, body: data ? JSON.stringify(data) : undefined });
    const raw = await res.text();
    let body: any;
    try { body = JSON.parse(raw); } catch { body = raw; }
    return { status: res.status, body, headers: res.headers };
  };
  const suffix = randomUUID().slice(0,8);
  const reporterRole = await fixtureRole("history-reporter-"+suffix, ["news.view","news.update","news.create"]);
  const editorRole = await fixtureRole("history-editor-"+suffix, ["news.view","news.update","news.publish","news.delete"]);
  const viewRole = await fixtureRole("history-view-"+suffix, ["news.view"]);
  const unrelatedRole = await fixtureRole("history-unrelated-"+suffix, ["dashboard.view"]);
  const [reporter, editor, former, viewer, unrelated, inactive] = await Promise.all([
    fixtureUser([reporterRole]), fixtureUser([editorRole]), fixtureUser([viewRole]),
    fixtureUser([viewRole]), fixtureUser([unrelatedRole]), fixtureUser([viewRole],"inactive"),
  ]);
  const password = "synthetic-history-test-password1", passwordHash = await bcrypt.hash(password,4);
  async function login(user: typeof reporter.user) {
    await prisma.user.update({where:{id:user.id},data:{passwordHash,emailVerifiedAt:new Date()}});
    const result = await request("/api/v1/auth/login","POST",{email:user.email,password});
    assert.equal(result.status,200,JSON.stringify(result.body));
    return result.headers.getSetCookie().find(c => c.startsWith("dx_session="))!.split(";")[0];
  }
  const reporterCookie = await login(reporter.user), editorCookie = await login(editor.user);
  const category = await prisma.newsCategory.create({data:{name:"History "+suffix,slug:"history-"+suffix}});
  const stories = "/api/v1/admin/news", publicStories = "/api/v1/public/news";
  const created = await request(stories,"POST",{
    title:"History "+suffix, categoryId:String(category.id), author:"Test reporter",
    thumbnailUrl:"https://example.test/test.jpg", thumbnailAltText:"Synthetic image", content:"<p>Initial body</p>",
  },reporterCookie);
  assert.equal(created.status,201,JSON.stringify(created.body));
  const id = created.body.data.id as string, path = stories+"/"+id;
  const review = (action:string,version:number,cookie=editorCookie,extra={}) =>
    request(path+"/"+action,"POST",{newsId:id,version,...extra},cookie);
  const patch = (version:number,data:object,cookie=reporterCookie) =>
    request(path,"PATCH",{expectedRevisionVersion:version,...data},cookie);
  const history = async (query="",token=viewer.token) => {
    const result = await request(path+"/history"+query,"GET",undefined,undefined,token);
    assert.equal(result.status,200,JSON.stringify(result.body));
    assert.match(result.headers.get("cache-control")??"",/private.*no-store/);
    assert.match(result.headers.get("x-robots-tag")??"",/noindex/);
    assert.match(result.headers.get("vary")??"",/Cookie/i);
    return newsHistoryResponseSchema.parse(result.body);
  };
  assert.deepEqual((await history()).data,[]);
  const feedback = "Private source follow-up "+suffix;
  assert.equal((await review("submit",1,reporterCookie)).status,200);
  assert.equal((await review("return",1,editorCookie,{reason:feedback})).status,200);
  assert.equal((await review("approve",1)).status,409);
  assert.equal((await patch(1,{content:"<p>Reviewed copy</p>"})).status,200);
  assert.equal((await review("submit",2,reporterCookie)).status,200);
  assert.equal((await review("approve",2,reporterCookie)).status,403);
  assert.equal((await review("approve",2)).status,200);
  assert.equal((await review("approve",2)).status,409);
  assert.equal((await patch(2,{title:"Corrected news"})).status,200);
  assert.equal((await review("submit",3,reporterCookie)).status,200);
  assert.equal((await review("approve",3)).status,200);
  // A newer unapproved working draft exists. Withdrawal must point at v3,
  // never the draft snapshot or the newly created withdrawal working revision.
  assert.equal((await patch(3,{title:"Private working text"})).status,200);
  assert.equal((await patch(4,{publicationStatus:"DRAFT"})).status,403);
  assert.equal((await patch(4,{publicationStatus:"DRAFT"},editorCookie)).status,403);
  const withdrawal = { newsId:id, expectedRevisionVersion:4, expectedLiveRevisionVersion:3 };
  assert.equal((await request(path+"/withdraw","POST",withdrawal,reporterCookie)).status,403);
  assert.equal((await request(path+"/withdraw","POST",withdrawal,editorCookie)).status,200);
  assert.equal((await request(path+"/withdraw","POST",withdrawal,editorCookie)).status,409);
  assert.equal((await request(publicStories+"/"+id)).status,404);
  assert.equal((await review("submit",5,reporterCookie)).status,200);
  assert.equal((await review("approve",5)).status,200);
  const full = await history("?limit=50");
  const events = [...full.data].reverse();
  assert.deepEqual(events.map(e=>[e.kind,e.version,e.actorId]),[
    ["SUBMITTED",1,reporter.user.id],["RETURNED",1,editor.user.id],
    ["SUBMITTED",2,reporter.user.id],["APPROVED",2,editor.user.id],["RELEASED",2,editor.user.id],
    ["CORRECTION",3,reporter.user.id],["SUBMITTED",3,reporter.user.id],
    ["APPROVED",3,editor.user.id],["RELEASED",3,editor.user.id],
    ["CORRECTION",4,reporter.user.id],["WITHDRAWN",3,editor.user.id],
    ["SUBMITTED",5,reporter.user.id],["APPROVED",5,editor.user.id],["REPUBLISHED",5,editor.user.id],
  ]);
  assert.equal(events[1].feedback,feedback);
  assert.ok(events.filter(e=>e.kind==="APPROVED").every(e=>e.actorKind==="HUMAN_REVIEWER"&&e.actorName===editor.user.name));
  assert.equal(events[3].occurredAt,events[4].occurredAt);
  assert.equal(events[5].actorKind,"STAFF_ACCOUNT");
  assert.equal(full.nextCursor,null);
  const paged: string[] = []; let cursor: string|null = null;
  do {
    const page = await history("?limit=3"+(cursor?"&cursor="+cursor:""));
    paged.push(...page.data.map(row=>row.id)); cursor=page.nextCursor;
  } while(cursor);
  assert.deepEqual(paged,full.data.map(row=>row.id));
  const publicResult = await request(publicStories+"/"+id);
  assert.equal(publicResult.status,200);
  assert.doesNotMatch(JSON.stringify(publicResult.body),new RegExp(feedback));
  for(const key of ["feedback","actorId","actorKind","actorName","history","publicationEvents"]) assert.equal(publicResult.body.data[key],undefined);
  assert.equal((await request(publicStories+"/"+id+"/history")).status,404);
  for (const [token,expected] of [[undefined,[401]],[unrelated.token,[403]],[inactive.token,[401,403]]] as const) {
    const denied=await request(path+"/history","GET",undefined,undefined,token);
    assert.ok((expected as readonly number[]).includes(denied.status));
    assert.match(denied.headers.get("cache-control")??"",/no-store/);
    assert.doesNotMatch(JSON.stringify(denied.body),new RegExp(feedback));
  }
  const other = await request(stories,"POST",{title:"Other private history"},reporterCookie);
  const wrong = await request(stories+"/"+other.body.data.id+"/history?cursor="+events[0].id,"GET",undefined,undefined,viewer.token);
  assert.equal(wrong.status,400);
  for(const query of ["?limit=0","?limit=51","?cursor=0","?cursor=9223372036854775808","?limit=1.5","?unknown=true"]) {
    assert.equal((await request(path+"/history"+query,"GET",undefined,undefined,viewer.token)).status,400);
  }
  // A historical audit actor may be unavailable without erasing its id.
  await prisma.newsPublicationEvent.create({data:{newsId:BigInt(other.body.data.id),version:1,kind:"CORRECTION",actorKind:"STAFF_ACCOUNT",actorId:former.user.id}});
  await prisma.user.delete({where:{id:former.user.id}});
  const formerResult=await request(stories+"/"+other.body.data.id+"/history","GET",undefined,undefined,viewer.token);
  assert.equal(formerResult.body.data[0].actorId,former.user.id);
  assert.equal(formerResult.body.data[0].actorName,null);
  await assert.rejects(prisma.newsPublicationEvent.update({where:{id:BigInt(events[0].id)},data:{actorId:viewer.user.id}}));
  await assert.rejects(prisma.newsPublicationEvent.delete({where:{id:BigInt(events[0].id)}}));
  await assert.rejects(prisma.newsPublicationEvent.create({data:{newsId:BigInt(id),version:1,kind:"SUBMITTED",actorKind:"STAFF_ACCOUNT",actorId:reporter.user.id}}));
  assert.deepEqual((await history("?limit=50")).data,full.data);
  // Invalid approval adds no approval or release (not merely hidden in the DTO).
  const incomplete=await request(stories,"POST",{title:"Incomplete history draft",thumbnailUrl:"https://example.test/fixture.jpg",thumbnailAltText:"Synthetic cover"},reporterCookie);
  const incompleteId=incomplete.body.data.id;
  assert.equal((await request(stories+"/"+incompleteId+"/submit","POST",{newsId:incompleteId,version:1},reporterCookie)).status,200);
  assert.equal((await request(stories+"/"+incompleteId+"/approve","POST",{newsId:incompleteId,version:1},editorCookie)).status,400);
  const invalidEvents=await prisma.newsPublicationEvent.findMany({where:{newsId:BigInt(incompleteId)}});
  assert.deepEqual(invalidEvents.map(e=>e.kind),["SUBMITTED"]);
  // Soft deletion of a public story also records the removed exact version
  // without leaving the private edit/preview/history endpoint accessible.
  assert.equal((await request(path+"?expectedRevisionVersion=5","DELETE",undefined,editorCookie)).status,200);
  const removed=await prisma.newsPublicationEvent.findFirst({where:{newsId:BigInt(id)},orderBy:{id:"desc"}});
  assert.equal(removed?.kind,"WITHDRAWN"); assert.equal(removed?.version,5);
  assert.equal((await request(path+"/history","GET",undefined,undefined,viewer.token)).status,404);
});
