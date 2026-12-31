import assert from "node:assert/strict";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { contactSubmissionDtoSchema, contactCreateTopics, normalizeContactArticleUrl } from "@repo/shared-schema";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";

test("article URL normalization requires the public origin and one article segment", () => {
  const origin = "https://news.example.test";
  assert.equal(normalizeContactArticleUrl(origin + "/news/example-story/?utm_source=test#top", origin), origin + "/news/example-story");
  for (const url of ["https://evil.example.test/news/example", "https://u:p@news.example.test/news/example",
    origin + "/preview/example", origin + "/news/example/preview", origin + "/news/example?preview=true",
    origin + "/news/example?token=test", origin + "/preview/../news/example", origin + "/news", origin + "/news/a%2fb", origin + "/news/a%00",
    "javascript:alert(1)", origin + "/news/example extra"]) assert.equal(normalizeContactArticleUrl(url, origin), null, url);
});

test("contact HTTP route stores once, rejects field errors, CAPTCHA and throttling", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  assert.equal(new URL(process.env.DATABASE_URL ?? "").hostname, "127.0.0.1");
  const saved = {PUBLIC_SITE_URL:env.PUBLIC_SITE_URL,CAPTCHA_ENABLED:env.CAPTCHA_ENABLED,CAPTCHA_SECRET_KEY:env.CAPTCHA_SECRET_KEY};
  const origin = "https://news.example.test";
  Object.assign(env, {PUBLIC_SITE_URL:origin,CAPTCHA_ENABLED:true,CAPTCHA_SECRET_KEY:"synthetic"});
  const realFetch = globalThis.fetch;
  let captchaCalls=0;
  globalThis.fetch = (async (url: Parameters<typeof fetch>[0], options?: RequestInit) => {
    if (String(url) !== "https://www.google.com/recaptcha/api/siteverify") return realFetch(url,options);
    captchaCalls++;
    const token = (options?.body as URLSearchParams).get("response");
    return new Response(JSON.stringify({success: token === "valid", action:"contact_submit", score:0.95}));
  }) as typeof fetch;
  const api = createApp().listen(0, "127.0.0.1");
  await new Promise<void>(r => api.once("listening",r));
  t.after(async () => { globalThis.fetch=realFetch; Object.assign(env,saved); api.close(); await prisma.$disconnect(); });
  const base = "http://127.0.0.1:" + (api.address() as AddressInfo).port;
  const path = "/api/v1/public/contact";
  const email = "contact-" + randomUUID() + "@example.test";
  const payload = {fullName:"Synthetic Reader",email,message:"A synthetic correction submitted for testing.",topic:"correction",captchaToken:"valid"};
  const count = () => prisma.contactSubmission.count({where:{email}});
  const post = async (changes:Record<string,unknown>={},ip="192.0.2.10",endpoint=path) => realFetch(base+endpoint,{
    method:"POST",headers:{"Content-Type":"application/json","X-Forwarded-For":ip},body:JSON.stringify({...payload,...changes}),
  });
  const wrongRoute = await post({},"192.0.2.11",path+"/contact");
  assert.equal(wrongRoute.status,404);
  assert.equal(await count(),0);
  for (const [index, topic] of contactCreateTopics.entries()) {
    const articleUrl = topic === "correction" ? origin+"/news/example-story?utm_source=link#top" : null;
    const result=await post({topic,articleUrl},"192.0.2.12");
    assert.equal(result.status,201);
    const dto=contactSubmissionDtoSchema.parse((await result.json()).data);
    assert.equal(dto.topic,topic);
    assert.equal(dto.articleUrl,topic==="correction"?origin+"/news/example-story":null);
    assert.equal(await count(),index+1);
  }
  const before = captchaCalls;
  for (const [changes, field] of [
    [{fullName:""},"fullName"], [{email:"invalid"},"email"], [{topic:"business"},"topic"],
    [{message:""},"message"], [{organization:"x".repeat(256)},"organization"],
    [{articleUrl:"https://evil.example.test/news/a"},"articleUrl"],
    [{articleUrl:origin+"/news/a?preview=true"},"articleUrl"],
  ] as const) {
    const res=await post(changes,"192.0.2.13");
    assert.equal(res.status,400);
    const body=await res.json();
    assert.ok(body.issues.some((x:{path:string[]})=>x.path[0]===field));
    assert.equal(await count(),4);
  }
  assert.equal(captchaCalls,before);
  const failed=await post({captchaToken:"rejected"},"192.0.2.14");assert.equal(failed.status,400);
  assert.equal(await count(),4);
  // Retry after a rejected CAPTCHA only stores the successful attempt.
  assert.equal((await post({},"192.0.2.14")).status,201);
  assert.equal(await count(),5);
  for(let i=0;i<10;i++) assert.equal((await post({captchaToken:"rejected"},"192.0.2.15")).status,400);
  const limited=await post({},"192.0.2.15");
  assert.equal(limited.status,429);
  assert.ok(Number(limited.headers.get("Retry-After"))>0);
  assert.equal(await count(),5);
});
