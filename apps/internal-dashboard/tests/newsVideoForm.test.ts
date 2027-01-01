import assert from "node:assert/strict";
import { test } from "node:test";
import type { NewsDto, NewsVideoDraft } from "@repo/shared-schema";
import { assessPublishReadiness, defaultNewsFormValues, newsFormSchema, toUpdateNewsRequest, valuesFromNews } from "../src/pages/news/newsFormSchema";
import { compareReviewSnapshots, snapshotFromNews } from "../src/pages/news/newsReviewSnapshot";
import { previewVideoUrl } from "../src/pages/news/NewsVideoPreview";

const cover="https://fixture.invalid/cover.jpg";
const video:NewsVideoDraft={contractVersion:1,provider:"youtube",videoId:"Example1234",poster:{url:cover,altText:"Reporter"},
  captionTrack:{language:"id",verified:true},transcript:"Transcript remains readable."};
const ready={...defaultNewsFormValues,title:"Video report",categoryId:"1",author:"Reporter",thumbnailUrl:cover,thumbnailAltText:"Reporter",content:"<p>Readable article</p>"};
const saved:NewsDto={id:"42",revisionVersion:1,reviewState:"DRAFT",title:"Video report",categoryId:"1",category:null,author:"Reporter",
  thumbnailUrl:cover,thumbnailAltText:"Reporter",thumbnailPublicId:"fixture",content:"<p>Readable article</p>",metaDescription:null,slug:"video-report",
  publicationStatus:"DRAFT",publishedAt:null,createdAt:"2027-01-01T00:00:00.000Z",updatedAt:"2027-01-01T00:00:00.000Z",deletedAt:null,video};
test("video form preserves incomplete drafts, derives exact poster and refuses unsafe identifiers",()=>{
  const blank={...ready,video:{contractVersion:1,provider:"youtube"} as NewsVideoDraft};
  assert.ok(newsFormSchema.safeParse(blank).success);
  assert.equal(toUpdateNewsRequest(blank).video?.videoId,undefined);
  assert.ok(assessPublishReadiness(blank).issues.some(i=>i.path[0]==="video"));
  assert.ok(assessPublishReadiness({...ready,video}).ready);
  assert.equal(newsFormSchema.safeParse({...ready,video:{...video,videoId:"https://unsafe.invalid/"}}).success,false);
  assert.throws(()=>toUpdateNewsRequest({...ready,video:{...video,videoId:"../invalid"}}));
  const changed=toUpdateNewsRequest({...ready,video,thumbnailUrl:"https://fixture.invalid/new.jpg",thumbnailAltText:"New cover"});
  assert.deepEqual(changed.video?.poster,{url:"https://fixture.invalid/new.jpg",altText:"New cover"});
  assert.equal(toUpdateNewsRequest({...ready,video,thumbnailUrl:null,thumbnailAltText:null}).video?.poster,undefined);
  assert.equal(toUpdateNewsRequest({...ready,video:null}).video,null);
  assert.equal(toUpdateNewsRequest(ready).video,undefined);
});
test("revision hydration and comparison reflect video only on the saved snapshot",()=>{
  const values=valuesFromNews(saved);assert.deepEqual(values.video,video);
  const [before,after]=[snapshotFromNews(saved),snapshotFromNews({...saved,revisionVersion:2,video:{...video,transcript:"Corrected text"}})];
  assert.ok(compareReviewSnapshots(before!,after!).some(field=>field.key==="video"&&field.after?.includes("Corrected text")));
  assert.ok(compareReviewSnapshots(before!,snapshotFromNews({...saved,video:null})!).some(field=>field.key==="video"&&field.after===null));
  assert.equal(valuesFromNews({...saved,video:undefined}).video,undefined);
});
test("private player uses only the fixed privacy-enhanced origin and omits auto-play",()=>{
  const url=new URL(previewVideoUrl(video)!);
  assert.equal(url.origin,"https://www.youtube-nocookie.com");assert.equal(url.pathname,"/embed/Example1234");
  assert.equal(url.searchParams.get("autoplay"),"0");assert.equal(url.searchParams.get("cc_lang_pref"),"id");
  assert.equal(previewVideoUrl({...video,videoId:"https://unsafe.invalid/"}),null);
  assert.equal(previewVideoUrl({...video,provider:"evil"}),null);
  assert.equal(previewVideoUrl({contractVersion:1,provider:"youtube"}),null);
});
