import assert from "node:assert/strict";
import { test } from "node:test";
import { newsReviewSnapshotSchema, type NewsDto, type NewsReviewSnapshot } from "@repo/shared-schema";
import { compareReviewSnapshots, snapshotFromNews } from "../src/pages/news/newsReviewSnapshot";

const snapshot: NewsReviewSnapshot = {
  version: 1, title: "Approved story", author: "Writer", category: { id: "42", name: "News" },
  thumbnailUrl: "https://example.test/cover.png", thumbnailAltText: "Cover",
  content: encodeURIComponent("<p>50% article</p>"), metaDescription: "Before", gallery: [],
};
test("compares specific approved and submitted fields without treating encoded representation as a change", () => {
  const after = { ...snapshot, version: 2, title: "Submitted story", content: "<p>50% article</p>", metaDescription: "After" };
  const diff = compareReviewSnapshots(snapshot, after);
  assert.deepEqual(diff.map(f => f.key), ["title", "metaDescription"]);
  assert.equal(diff[0].before, "Approved story");
  assert.equal(diff[0].after, "Submitted story");
  assert.equal(compareReviewSnapshots(snapshot, { ...after, content: "<p><strong>50%</strong> article</p>" }).find(f=>f.key==="content")?.after, "<p><strong>50%</strong> article</p>");
});
test("projects only the actual saved revision and includes full gallery and metadata", () => {
  const news = { ...snapshot, revisionVersion: 3, title: "Saved article", gallery: [
    {url:"https://example.test/gallery.png", altText:"Gallery", caption:"Caption", credit:"Credit"}
  ] } as unknown as NewsDto;
  const actual = snapshotFromNews(news);
  assert.ok(actual && newsReviewSnapshotSchema.safeParse(actual).success);
  assert.equal(actual.version, 3);
  assert.equal(actual.title, news.title);
  assert.deepEqual(actual.gallery, news.gallery);
  assert.equal(snapshotFromNews({...news,revisionVersion:undefined}),null);
});

test("compares public correction fields separately from private reviewer feedback", () => {
  const proposed = {...snapshot,version:2,materialCorrection:true,correctionNote:"Corrected facts."};
  assert.deepEqual(compareReviewSnapshots(snapshot,proposed).map(x=>x.key),["materialCorrection","correctionNote"]);
  const dto = {...proposed,revisionVersion:2,reviewReason:"Private reason"} as unknown as NewsDto;
  const actual = snapshotFromNews(dto);
  assert.equal(actual?.correctionNote,"Corrected facts.");
  assert.equal(actual?.materialCorrection,true);
  assert.equal(Object.hasOwn(actual!,"reviewReason"),false);
});

test("cover credit is part of the exact review snapshot and separate from alt text", () => {
  const proposed={...snapshot,version:2,thumbnailAltText:"New cover description",thumbnailCredit:"Photo by Fixture B"};
  const diff=compareReviewSnapshots(snapshot,proposed);
  assert.deepEqual(diff.map(f=>f.key),["thumbnailAltText","thumbnailCredit"]);
  assert.equal(diff[1].before,null);
  assert.equal(diff[1].after,"Photo by Fixture B");
  const dto={...proposed,revisionVersion:2} as unknown as NewsDto;
  assert.equal(snapshotFromNews(dto)?.thumbnailCredit,proposed.thumbnailCredit);
  assert.ok(newsReviewSnapshotSchema.safeParse(snapshot).success);
});
