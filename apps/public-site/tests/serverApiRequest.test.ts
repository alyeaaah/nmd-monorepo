import assert from "node:assert/strict";
import { test } from "node:test";
import { publicApiRequest } from "../src/lib/serverApiRequest";

const host = "https://staging-api-internal.nmdc-feed.id";
const config = { NMDC_CF_ACCESS_CLIENT_ID: "synthetic-access-id", NMDC_CF_ACCESS_CLIENT_SECRET: "synthetic-access-secret" };

test("ordinary local and non-staging public API calls retain existing behavior", () => {
  assert.deepEqual(publicApiRequest(new URL("http://127.0.0.1:4000/api/v1/public/news"), {}), { headers: { Accept: "application/json" } });
  assert.deepEqual(publicApiRequest(new URL("https://api.example.invalid/api/v1/public/news"), {}), { headers: { Accept: "application/json" } });
});
test("pinned staging public reads carry service headers and reject redirects", () => {
  for (const p of ["catalog-settings","news","news/lead","news/slug/story-name","news/123","news/authors","news/authors/author-name","news/authors/author-name/profile","news/topics","news/topics/topic-name","news/topics/eligibility/check","news-categories","news-categories/section","products","products/123","product-categories"]) {
    const result = publicApiRequest(new URL(host+"/api/v1/public/"+p+"?page=1"), config);
    assert.deepEqual(result,{headers:{Accept:"application/json","CF-Access-Client-Id":"synthetic-access-id","CF-Access-Client-Secret":"synthetic-access-secret"},redirect:"error"});
  }
});
test("fail closed if credentials absent, partial, mismatched or routed outside the read allowlist", () => {
  const url = new URL(host+"/api/v1/public/news");
  for (const env of [{},{NMDC_CF_ACCESS_CLIENT_ID:"synthetic-access-id"},{NMDC_CF_ACCESS_CLIENT_SECRET:"synthetic-access-secret"}]) {
    assert.throws(()=>publicApiRequest(url,env), /Invalid staging API/);
  }
  for (const bad of [
    "http://staging-api-internal.nmdc-feed.id/api/v1/public/news",
    "https://staging-api-internal.nmdc-feed.id:444/api/v1/public/news",
    "https://user@staging-api-internal.nmdc-feed.id/api/v1/public/news",
    "https://staging-api-internal.nmdc-feed.id.evil.invalid/api/v1/public/news",
    host+"/api/v1/admin/news", host+"/api/v1/public/contact", host+"/api/v1/public/unknown",
    host+"/api/v1/public/news/authors/name/extra",host+"/api/v1/public/news/authors/%2Fadmin",host+"/api/v1/public/news/authors/Name/profile",host+"/api/v1/public/news/topics/Name",host+"/api/v1/public/news/topics/../admin",host+"/api/v1/public/news/topics/eligibility/extra",host+"/api/v1/public/news/topics/%2Fadmin",
  ]) assert.throws(()=>publicApiRequest(new URL(bad),config),/Invalid staging API/);
});
