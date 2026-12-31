import assert from "node:assert/strict";
import { test } from "node:test";
import type { NewsDto } from "@repo/shared-schema";
import {
  assessPublishReadiness, defaultNewsFormValues, newsFormSchema,
  serializeUnsavedNews, toUpdateNewsRequest, valuesFromNews,
} from "../src/pages/news/newsFormSchema";

const now = "2026-01-01T00:00:00.000Z";
const fixture = (content: string | null): NewsDto => ({
  id: "1", revisionVersion: 4, reviewState: "DRAFT", reviewReason: null,
  publicationStatus: "DRAFT", title: "50% synthetic", author: null, categoryId: null,
  category: null, thumbnailUrl: null, thumbnailPublicId: null, thumbnailAltText: null,
  content, metaDescription: "Keep description 50%", slug: "synthetic", createdAt: now,
  updatedAt: now, publishedAt: null, deletedAt: null,
});

test("draft mapping copies query data; literal/encoded percent content decodes once", () => {
  const raw = "<p><strong>50%</strong> progress %25</p>";
  for (const stored of [raw, encodeURIComponent(raw)]) {
    const original = Object.freeze(fixture(stored));
    for (let i = 0; i < 4; i++) {
      const values = valuesFromNews(original);
      assert.equal(values.content, raw);
      assert.equal(values.metaDescription, original.metaDescription);
      const payload = toUpdateNewsRequest(values, { expectedRevisionVersion: 4 });
      assert.equal(payload.content, encodeURIComponent(raw));
      assert.equal(payload.expectedRevisionVersion, 4);
      values.content = "changed";
      assert.equal(original.content, stored);
    }
  }
  assert.notEqual(valuesFromNews(), defaultNewsFormValues);
});

test("title-only drafts remain valid, but publication errors map to controls", () => {
  const values = { ...defaultNewsFormValues, title: "Title only" };
  assert.ok(newsFormSchema.safeParse(values).success);
  assert.deepEqual(assessPublishReadiness(values).issues.map(i => i.path[0]).sort(),
    ["author", "categoryId", "content", "thumbnailAltText", "thumbnailUrl"]);
  const complete = { ...values, categoryId: "1", author: "Writer", thumbnailUrl: "https://example.test/cover.png",
    thumbnailAltText: "Photo", content: "<p>50% done</p>" };
  assert.ok(assessPublishReadiness(complete, { categoryActive: true }).ready);
  assert.ok(!assessPublishReadiness(complete, { categoryActive: false }).ready);
  assert.ok(!assessPublishReadiness({ ...complete, content: "<p>&nbsp;<br></p>" }).ready);
  assert.ok(assessPublishReadiness({ ...complete, content: null }, {gallery: [
    {url: "https://example.test/gallery.png", altText: "Photo", caption: "Caption", credit: "Credit"}
  ]}).ready);
  assert.deepEqual(JSON.parse(serializeUnsavedNews(complete)), complete);
});

test("material correction can save a private draft but requires a separate public note for submission", () => {
  const draft = { ...defaultNewsFormValues, title: "Correction", categoryId: "1", author: "Writer",
    thumbnailUrl: "https://example.test/cover.png", thumbnailAltText: "Cover", content: "<p>Corrected body</p>",
    materialCorrection: true, correctionNote: null };
  assert.ok(newsFormSchema.safeParse(draft).success);
  assert.ok(assessPublishReadiness(draft).issues.some(i => i.path[0] === "correctionNote"));
  assert.ok(!assessPublishReadiness({ ...draft, correctionNote: "  " }).ready);
  const ready = { ...draft, correctionNote: "Clarified the date." };
  assert.ok(assessPublishReadiness(ready).ready);
  assert.equal(toUpdateNewsRequest(ready, { expectedRevisionVersion: 5 }).correctionNote, ready.correctionNote);
  assert.equal(toUpdateNewsRequest({...ready,materialCorrection:false}).correctionNote, null);
  assert.equal(JSON.parse(serializeUnsavedNews(ready)).correctionNote, ready.correctionNote);
  const previous = { ...fixture("<p>Published</p>"), publishedAt: now, reviewState: "APPROVED" as const, materialCorrection:true, correctionNote:"Prior public correction" };
  assert.equal(valuesFromNews(previous).materialCorrection,false);
  assert.equal(valuesFromNews(previous).correctionNote,null);
  const returned = valuesFromNews({...previous,reviewState:"RETURNED",reviewReason:"Private feedback"});
  assert.equal(returned.materialCorrection,true);
  assert.equal(returned.correctionNote,"Prior public correction");
});

test("cover credit and alt reopen, clear, and serialize with the exact draft", () => {
  const stored = { ...fixture("<p>Body</p>"), thumbnailUrl:"https://example.test/cover.png", thumbnailAltText:"Reporter interviewing a source", thumbnailCredit:"Photographer A" };
  const values = valuesFromNews(stored);
  assert.equal(values.thumbnailAltText, stored.thumbnailAltText);
  assert.equal(values.thumbnailCredit, stored.thumbnailCredit);
  assert.equal(valuesFromNews(fixture("<p>Legacy body</p>")).thumbnailCredit,null);
  const cleared = newsFormSchema.parse({...values,thumbnailCredit:"   ",thumbnailAltText:"\t"});
  const payload = toUpdateNewsRequest(cleared,{expectedRevisionVersion:4});
  assert.equal(payload.thumbnailCredit,null);
  assert.equal(payload.thumbnailAltText,null);
  assert.equal(JSON.parse(serializeUnsavedNews(values)).thumbnailCredit,"Photographer A");
  const ready = {...values,categoryId:"1",author:"Reporter",thumbnailAltText:"---"};
  assert.ok(assessPublishReadiness(ready).issues.some(i=>i.path[0]==="thumbnailAltText"));
  assert.ok(assessPublishReadiness({...ready,thumbnailAltText:"Warga berdiskusi",thumbnailCredit:null}).ready);
});
