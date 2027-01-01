import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { newsRevisionPreviewSchema } from "@repo/shared-schema";

test("private preview reads only the exact saved revision with no-store on every outcome", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  assert.equal(new URL(process.env.DATABASE_URL ?? "").hostname, "127.0.0.1");
  const api = createApp().listen(0, "127.0.0.1");
  await new Promise<void>(resolve => api.once("listening", resolve));
  const origin = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  t.after(async () => { api.close(); await prisma.$disconnect(); });
  const suffix = randomUUID().slice(0,8);
  const staffRole = await fixtureRole(`preview_staff_${suffix}`, ["news.view","news.create","news.update","news.delete"]);
  const viewRole = await fixtureRole(`preview_view_${suffix}`, ["news.view"]);
  const otherRole = await fixtureRole(`preview_other_${suffix}`, ["dashboard.view"]);
  const [staff,readOnly,other,inactive] = await Promise.all([
    fixtureUser([staffRole]),fixtureUser([viewRole]),fixtureUser([otherRole]),fixtureUser([staffRole],"inactive")
  ]);
  const request = async (path: string, method = "GET", token?: string, data?: unknown) => {
    const res = await fetch(origin+path,{method,headers:{...(token?{Authorization:"Bearer "+token}:{}),...(data?{"Content-Type":"application/json"}:{})},body:data?JSON.stringify(data):undefined});
    return {status:res.status,body:await res.json() as any,headers:res.headers};
  };
  const privateHeaders = (response: Awaited<ReturnType<typeof request>>) => {
    assert.match(response.headers.get("cache-control")??"",/private.*no-store/);
    assert.match(response.headers.get("x-robots-tag")??"",/noindex.*nofollow/);
    assert.match(response.headers.get("vary")??"",/Cookie/i);
    assert.match(response.headers.get("vary")??"",/Authorization/i);
  };
  const marker = `private-preview-${suffix}`;
  const stories = "/api/v1/admin/news";
  const create=await request(stories,"POST",staff.token,{title:marker,content:encodeURIComponent("<p>50% saved <script>alert(1)</script><strong>text</strong></p>"),metaDescription:"Saved v1"});
  assert.equal(create.status,201,JSON.stringify(create.body));
  const id=create.body.data.id, path=stories+"/"+id;
  const preview=(version:string)=>path+"/revisions/"+version+"/preview";
  const exact=await request(preview("1"),"GET",readOnly.token);
  assert.equal(exact.status,200,JSON.stringify(exact.body));
  privateHeaders(exact);
  assert.ok(newsRevisionPreviewSchema.safeParse(exact.body.data).success);
  assert.equal(exact.body.data.newsId,id);
  assert.equal(exact.body.data.version,1);
  assert.equal(exact.body.data.title,marker);
  assert.match(exact.body.data.content,/50% saved .*<strong>text<\/strong>/);
  assert.doesNotMatch(exact.body.data.content,/script|alert\(/);
  assert.equal(exact.body.data.metaDescription,"Saved v1");
  assert.equal(exact.body.data.thumbnailUrl,null);
  for (const [token,statuses] of [[undefined,[401]],[other.token,[403]],[inactive.token,[401,403]]] as const) {
    const denied=await request(preview("1"),"GET",token);
    assert.ok((statuses as readonly number[]).includes(denied.status),JSON.stringify(denied.body));
    privateHeaders(denied);
    assert.doesNotMatch(JSON.stringify(denied.body),new RegExp(marker));
  }
  for (const version of ["0","-1","1.5","2147483648","abc"]) {
    const denied=await request(preview(version),"GET",staff.token);
    assert.equal(denied.status,400); privateHeaders(denied);
  }
  const newer=await request(path,"PATCH",staff.token,{expectedRevisionVersion:1,title:"Newer draft",content:"<p>Newer text</p>"});
  assert.equal(newer.status,200);
  assert.equal((await request(preview("1"),"GET",staff.token)).body.data.title,marker);
  assert.equal((await request(preview("2"),"GET",staff.token)).body.data.title,"Newer draft");
  const missing=await request(preview("3"),"GET",staff.token);
  assert.equal(missing.status,404); privateHeaders(missing);
  const invalidId=await request(stories+"/9223372036854775808/revisions/1/preview","GET",staff.token);
  assert.equal(invalidId.status,400); privateHeaders(invalidId);
  assert.equal((await request("/api/v1/public/news/"+id)).status,404);
  assert.equal((await request("/api/v1/public/news?q="+encodeURIComponent(marker))).body.meta.total,0);
  const deletion=await request(path+"?expectedRevisionVersion=2","DELETE",staff.token);
  assert.equal(deletion.status,200,JSON.stringify(deletion.body));
  const deleted=await request(preview("1"),"GET",staff.token);
  assert.equal(deleted.status,404); privateHeaders(deleted);
});
