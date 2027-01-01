import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { signSession } from "../src/modules/v1/auth/session";
import { newsService } from "../src/modules/v1/news/news.service";
import { newsDatabaseNow, readNewsUtc, runNewsUtc } from "../src/modules/v1/news/news-utc";
import { runDueNewsReleases } from "../src/modules/v1/news/news-scheduled-worker";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { newsReleaseScheduleSchema } from "@repo/shared-schema";
import { createNewsSuggestionService } from "../src/modules/v1/news/news-suggestions.service";
import { createDraftGenerator } from "../src/lib/draft-generator";

test("schedule contract requires an explicit UTC instant and genuine source timezone", () => {
  const scheduledFor = "2027-01-01T00:00:00.000Z";
  assert.equal(newsReleaseScheduleSchema.safeParse({ scheduledFor, sourceTimeZone: "Asia/Jakarta" }).success, true);
  assert.equal(newsReleaseScheduleSchema.safeParse({ scheduledFor: "2027-01-01T07:00:00+07:00", sourceTimeZone: "Asia/Jakarta" }).success, false);
  assert.equal(newsReleaseScheduleSchema.safeParse({ scheduledFor, sourceTimeZone: "No/SuchZone" }).success, false);
  assert.equal(newsReleaseScheduleSchema.safeParse({ scheduledFor, sourceTimeZone: "+07:00" }).success, false);
});

test("editorial UTC transaction pins and restores the connection clock on commit and rollback", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async () => {
  assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
  const zone = async () => (await prisma.$queryRaw<{ tz: string }[]>`SELECT current_setting('TimeZone') AS tz`)[0].tz;
  const original = await zone();
  if (process.env.NMDC_TEST_DATABASE_TIME_ZONE) assert.equal(original, process.env.NMDC_TEST_DATABASE_TIME_ZONE);
  const clock = async (tx: Parameters<typeof newsDatabaseNow>[0]) => {
    const [row] = await tx.$queryRaw<{ tz: string; at: Date; ms: number }[]>`
      SELECT current_setting('TimeZone') AS tz, clock_timestamp() AS at,
        (extract(epoch FROM clock_timestamp())*1000)::double precision AS ms
    `;
    assert.equal(row.tz, "UTC");
    assert.ok(Math.abs(row.at.getTime()-row.ms)<2);
    assert.ok(Math.abs((await newsDatabaseNow(tx)).getTime()-Date.now())<10000);
  };
  await readNewsUtc(clock);
  assert.equal(await zone(), original);
  await assert.rejects(runNewsUtc(async tx => { await clock(tx); throw new Error("fixture rollback"); }), /fixture rollback/);
  assert.equal(await zone(), original);
});

test("scheduled publication locks exact human decision, due instant and first release; cancel, stale and revoked stay private", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
  const oldUrl = env.PUBLIC_SITE_URL, oldSecret = env.REVALIDATE_SECRET, oldOrigins = [...env.CORS_ORIGINS];
  const origin = "http://localhost:5173";
  env.CORS_ORIGINS.splice(0, env.CORS_ORIGINS.length, origin);
  let refreshes = 0, releasedAtRefresh = false, tracked: bigint | null = null;
  const cache = createServer(async (req, res) => {
    if (req.url !== "/api/revalidate" || req.headers["x-revalidate-secret"] !== "synthetic-schedule-cache-secret-only-fixture") {
      res.writeHead(403).end(); return;
    }
    refreshes++;
    if (tracked !== null) {
      const story = await prisma.news.findUnique({ where: { id: tracked } });
      releasedAtRefresh ||= story?.publicationStatus === "PUBLISHED";
    }
    res.writeHead(200).end();
  }).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => cache.once("listening", resolve));
  env.PUBLIC_SITE_URL = `http://127.0.0.1:${(cache.address() as AddressInfo).port}`;
  env.REVALIDATE_SECRET = "synthetic-schedule-cache-secret-only-fixture";
  const api = createApp().listen(0,"127.0.0.1");
  await new Promise<void>(resolve => api.once("listening",resolve));
  const base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  t.after(async () => { api.close(); cache.close(); env.PUBLIC_SITE_URL=oldUrl; env.REVALIDATE_SECRET=oldSecret;
    env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...oldOrigins); await prisma.$disconnect(); });
  const suffix = randomUUID().slice(0,8);
  const writerRole = await fixtureRole("schedule-writer-" + suffix, ["news.view","news.create","news.update","news.generate"]);
  const editorRole = await fixtureRole("schedule-editor-" + suffix, ["news.view","news.update","news.publish"]);
  const writer = await fixtureUser([writerRole]), editor = await fixtureUser([editorRole]), revoked = await fixtureUser([editorRole]);
  const cookie = (user: typeof writer.user, interactive=true) => "dx_session=" + signSession(user,interactive);
  const writerCookie = cookie(writer.user), editorCookie = cookie(editor.user), revokedCookie = cookie(revoked.user);
  const category = await prisma.newsCategory.create({ data: { name: "Schedule " + suffix, slug: "schedule-" + suffix } });
  const request = async (path: string, method="GET", data?: unknown, auth?: string) => {
    const res = await fetch(base+path,{method,headers:{Origin:origin,...(data?{"Content-Type":"application/json"}:{}),...(auth?{Cookie:auth}:{})},body:data?JSON.stringify(data):undefined});
    const raw = await res.text(); let body:any; try { body=JSON.parse(raw); } catch { body=raw; }
    return { status:res.status, body };
  };
  const path = "/api/v1/admin/news", publicPath = "/api/v1/public/news";
  async function submitted(label: string) {
    const response = await request(path,"POST",{title:label+" "+suffix,author:"Synthetic reporter",categoryId:String(category.id),
      thumbnailUrl:"https://example.invalid/story.jpg",thumbnailAltText:"Synthetic news cover",content:"<p>Synthetic story body</p>"},writerCookie);
    assert.equal(response.status,201,JSON.stringify(response.body));
    const id=String(response.body.data.id);
    assert.equal((await request(path+"/"+id+"/submit","POST",{newsId:id,version:1},writerCookie)).status,200);
    return id;
  }
  const [{ ms: startMs, tz }] = await prisma.$queryRaw<{ ms: number; tz: string }[]>`
    SELECT (extract(epoch FROM clock_timestamp())*1000)::double precision AS ms, current_setting('TimeZone') AS tz
  `;
  if (process.env.NMDC_TEST_DATABASE_TIME_ZONE) assert.equal(tz, process.env.NMDC_TEST_DATABASE_TIME_ZONE);
  assert.ok(Math.abs(startMs-Date.now())<10000, "independent SQL epoch and JS wall clock agree");
  const start = new Date(startMs);
  const due = new Date(start.getTime()+12000);
  const schedule={scheduledFor:due.toISOString(),sourceTimeZone:"Asia/Jakarta"};
  async function approve(id:string, options:unknown = schedule, auth=editorCookie) {
    return request(path+"/"+id+"/schedule","POST",{newsId:id,version:1,schedule:options},auth);
  }
  async function getJob(id:string) {
    const out = await request(path+"/"+id+"/schedule","GET",undefined,editorCookie);
    assert.equal(out.status,200,JSON.stringify(out.body));return out.body.data;
  }
  const valid = await submitted("Scheduled valid");
  tracked=BigInt(valid);
  assert.equal((await approve(valid,schedule,writerCookie)).status,403);
  assert.equal((await approve(valid,schedule,cookie(editor.user,false))).status,403);
  assert.equal((await approve(valid,{...schedule,scheduledFor:"2020-01-01T00:00:00Z"})).status,400);
  { const approved=await approve(valid); assert.equal(approved.status,200,JSON.stringify(approved.body)); }
  const validJob=await getJob(valid);assert.equal(validJob.state,"PENDING");
  assert.equal(validJob.approvingEditor,editor.user.name);
  assert.ok(Number.isFinite(Date.parse(validJob.approvedAt)));
  assert.equal(validJob.scheduledFor,due.toISOString());
  assert.ok(Date.parse(validJob.approvedAt)>=start.getTime() && Date.parse(validJob.approvedAt)<=Date.now()+1000);
  const [stored]=await prisma.$queryRaw<{dueMs:number;approvalMs:number;decisionMs:number}[]>`
    SELECT (extract(epoch FROM s.scheduled_for)*1000)::double precision AS "dueMs",
      (extract(epoch FROM s.approved_at)*1000)::double precision AS "approvalMs",
      (extract(epoch FROM d.decided_at)*1000)::double precision AS "decisionMs"
    FROM public.news_scheduled_releases s JOIN public.news_review_decisions d ON d.news_id=s.news_id AND d.version=s.version
    WHERE s.id=${validJob.id}::uuid
  `;
  assert.equal(stored.dueMs,due.getTime());
  assert.equal(Math.trunc(stored.approvalMs),Date.parse(validJob.approvedAt));
  assert.equal(stored.approvalMs,stored.decisionMs);
  const queued=(await request(path+"?pageSize=100","GET",undefined,editorCookie)).body.data.find((row:any)=>row.id===valid);
  assert.equal(queued.scheduledRelease.approvingEditor,editor.user.name);
  assert.equal(queued.scheduledRelease.approvedAt,validJob.approvedAt);
  assert.equal(queued.scheduledRelease.scheduledFor,validJob.scheduledFor);
  const publicList=await request(publicPath);
  assert.equal(publicList.status,200);
  assert.ok(!JSON.stringify(publicList.body).includes("scheduledRelease"));
  assert.equal((await request(path+"/"+valid+"/schedule")).status,401);
  assert.equal((await request(publicPath+"/"+valid)).status,404);
  assert.equal((await newsService.runDueSchedule(validJob.id,BigInt(valid))).outcome,"skipped");
  assert.equal(await prisma.newsPublicationEvent.count({where:{newsId:BigInt(valid),kind:"RELEASED"}}),0);
  assert.equal(refreshes,0);

  const cancelled=await submitted("Cancelled");assert.equal((await approve(cancelled)).status,200);
  const cancelledJob=await getJob(cancelled);
  const cancelPayload={newsId:cancelled,version:1,scheduleId:cancelledJob.id};
  assert.equal((await request(path+"/"+cancelled+"/schedule/cancel","POST",cancelPayload,writerCookie)).status,403);
  assert.equal((await request(path+"/"+cancelled+"/schedule/cancel","POST",cancelPayload,editorCookie)).status,200);
  assert.equal((await request(path+"/"+cancelled+"/schedule/cancel","POST",cancelPayload,editorCookie)).status,409);

  const stale=await submitted("Stale");assert.equal((await approve(stale)).status,200);
  assert.equal((await request(path+"/"+stale,"PATCH",{expectedRevisionVersion:1,title:"New private revision"},writerCookie)).status,200);
  assert.equal((await getJob(stale)).state,"CANCELLED");

  const generated=await submitted("AI regeneration");assert.equal((await approve(generated)).status,200);
  const fixtureGenerator=createDraftGenerator({async generate(){
    return {status:200,json:JSON.stringify({title:"Synthetic newer generated title",sourceIds:["fixture"]})};
  }},{AI_DRAFT_ENABLED:"true",AI_DRAFT_MODEL:"fixture",AI_DRAFT_TIMEOUT_MS:"5000"},()=>{});
  const suggestionService=createNewsSuggestionService({
    providerName:"schedule-fixture-"+suffix,model:"fixture",hashSecret:"synthetic-schedule-fixture-hash-secret",
    monthlyBudgetMicros:100000n,reservationMicros:1000n,maxRequestsPerMinute:10,maxInputBytes:24000,generate:fixtureGenerator,
  });
  const writerSession={userId:writer.user.id,ver:writer.user.tokenVersion,interactive:true};
  const suggestion=await suggestionService.generate(BigInt(generated),writerSession,{
    baseVersion:1,requestId:randomUUID(),brief:"Synthetic editorial brief",
    sources:[{id:"fixture",excerpt:"Synthetic reference"}],fields:["title"],
  });
  const applied=await suggestionService.apply(BigInt(generated),writerSession,suggestion.data.suggestionId,{expectedRevisionVersion:1,fields:["title"]});
  assert.equal(applied.revisionVersion,2);
  assert.equal((await getJob(generated)).state,"CANCELLED");
  assert.equal((await request(publicPath+"/"+generated)).status,404);

  const revokedStory=await submitted("Revoked");assert.equal((await approve(revokedStory,schedule,revokedCookie)).status,200);
  await prisma.user.update({where:{id:revoked.user.id},data:{tokenVersion:{increment:1}}});

  // Broken approval cannot normally be inserted: FK binds exact decision.
  // Corrupt a snapshot only in this isolated local DB as migration owner.
  const mismatch=await submitted("Mismatched approval");assert.equal((await approve(mismatch)).status,200);
  const mismatchJob=await getJob(mismatch);
  const direct=new URL(process.env.DIRECT_URL!);
  assert.equal(direct.hostname,"127.0.0.1");
  assert.notEqual(direct.username,new URL(process.env.DATABASE_URL!).username);
  const owner=new Client({connectionString:direct.toString()});await owner.connect();
  try {
    await assert.rejects(owner.query("INSERT INTO public.news_scheduled_releases(id,news_id,version,approved_actor_id,approved_at,approved_token_version,scheduled_for,source_time_zone) VALUES($1,$2,999,$3,clock_timestamp(),0,clock_timestamp()+interval '1 hour','Asia/Jakarta')",[randomUUID(),String(BigInt(mismatch)+10000000n),editor.user.id]),(error:any)=>error.code==="23503");
    await owner.query("UPDATE public.news_scheduled_releases SET approved_actor_id=$1 WHERE id=$2",[writer.user.id,mismatchJob.id]);
  } finally { await owner.end(); }

  const retryId=await submitted("Worker retry");assert.equal((await approve(retryId)).status,200);
  const retryJob=await getJob(retryId);
  const race=await submitted("Cancel race");assert.equal((await approve(race)).status,200);
  const raceJob=await getJob(race);

  const withdrawal=await submitted("Withdrawal");
  const immediate=await request(path+"/"+withdrawal+"/approve","POST",{newsId:withdrawal,version:1},editorCookie);
  assert.equal(immediate.status,200,JSON.stringify(immediate.body));
  const original=(await request(publicPath+"/"+withdrawal)).body.data;
  assert.ok(original.publishedAt);
  assert.equal((await request(path+"/"+withdrawal,"PATCH",{expectedRevisionVersion:1,title:"Scheduled correction"},writerCookie)).status,200);
  assert.equal((await request(path+"/"+withdrawal+"/submit","POST",{newsId:withdrawal,version:2},writerCookie)).status,200);
  assert.equal((await request(path+"/"+withdrawal+"/schedule","POST",{newsId:withdrawal,version:2,schedule},editorCookie)).status,200);
  assert.equal((await request(publicPath+"/"+withdrawal)).body.data.title,original.title);
  assert.equal((await request(path+"/"+withdrawal+"/withdraw","POST",{newsId:withdrawal,expectedRevisionVersion:2,expectedLiveRevisionVersion:1},editorCookie)).status,200);
  assert.equal((await getJob(withdrawal)).state,"CANCELLED");
  assert.equal((await request(publicPath+"/"+withdrawal)).status,404);

  const [{ ms: beforeDue }] = await prisma.$queryRaw<{ ms: number }[]>`SELECT (extract(epoch FROM clock_timestamp())*1000)::double precision AS ms`;
  await sleep(Math.max(0,due.getTime()-beforeDue+100));
  for(let i=0;i<3;i++) await newsService.recordScheduleFailure(retryJob.id,BigInt(retryId));
  assert.equal((await getJob(retryId)).state,"FAILED");
  assert.equal((await getJob(retryId)).attempts,3);
  assert.equal((await request(publicPath+"/"+retryId)).status,404);
  const [releaseRace,cancelRace]=await Promise.all([
    newsService.runDueSchedule(raceJob.id,BigInt(race)),
    request(path+"/"+race+"/schedule/cancel","POST",{newsId:race,version:1,scheduleId:raceJob.id},editorCookie),
  ]);
  assert.ok((releaseRace.outcome==="released"&&cancelRace.status===409)||(releaseRace.outcome==="skipped"&&cancelRace.status===200));
  // Previous immediate approval and withdrawal already requested cache refresh.
  const baselineRefreshes=refreshes;
  const [first,second]=await Promise.all([runDueNewsReleases(),runDueNewsReleases()]);
  assert.equal(first.released+second.released,1);
  assert.equal(first.failed+second.failed,2);
  assert.equal(refreshes,baselineRefreshes+1);assert.equal(releasedAtRefresh,true);
  const after = await getJob(valid);assert.equal(after.state,"COMPLETED");
  const live=(await request(publicPath+"/"+valid)).body.data;
  assert.ok(Date.parse(live.publishedAt)>=due.getTime());
  assert.ok(Date.parse(live.publishedAt)<=Date.now()+1000);
  assert.equal(after.scheduledFor,due.toISOString());
  assert.ok(Date.parse(after.finishedAt)>=due.getTime() && Date.parse(after.finishedAt)<=Date.now()+1000);
  const [release]=await prisma.$queryRaw<{releaseMs:number;publishedMs:number;finishedMs:number}[]>`
    SELECT (extract(epoch FROM e.occurred_at)*1000)::double precision AS "releaseMs",
      (extract(epoch FROM n.published_at)*1000)::double precision AS "publishedMs",
      (extract(epoch FROM s.finished_at)*1000)::double precision AS "finishedMs"
    FROM public.news_publication_events e JOIN public.news n ON n.id=e.news_id
    JOIN public.news_scheduled_releases s ON s.news_id=e.news_id AND s.version=e.version
    WHERE e.news_id=${BigInt(valid)} AND e.kind='RELEASED' AND e.actor_kind='SCHEDULER'
  `;
  assert.equal(Math.trunc(release.publishedMs),Date.parse(live.publishedAt));
  assert.equal(Math.trunc(release.finishedMs),Date.parse(after.finishedAt));
  assert.equal(release.releaseMs,release.finishedMs);
  const history=await request(path+"/"+valid+"/history","GET",undefined,editorCookie);
  assert.equal(history.status,200,JSON.stringify(history.body));
  const releasedEvent=history.body.data.find((event:any)=>event.kind==="RELEASED");
  assert.equal(Date.parse(releasedEvent.occurredAt),Math.trunc(release.releaseMs));
  assert.equal(await prisma.newsPublicationEvent.count({where:{newsId:BigInt(valid),kind:"RELEASED",actorKind:"SCHEDULER",actorId:null}}),1);
  assert.equal((await runDueNewsReleases()).released,0);
  assert.equal((await request(publicPath+"/"+valid)).body.data.publishedAt,live.publishedAt);
  for(const id of [cancelled,stale,generated,revokedStory,mismatch]) assert.equal((await request(publicPath+"/"+id)).status,404);
  assert.equal((await getJob(revokedStory)).resultCode,"approval_revoked");
  assert.equal((await getJob(mismatch)).resultCode,"missing_approval");
});
