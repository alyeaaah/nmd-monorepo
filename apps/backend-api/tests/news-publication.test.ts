import assert from "node:assert/strict";
import { test } from "node:test";
import { newsService, type NewsModel } from "../src/modules/v1/news/news.service";

const draft = { publicationStatus: "DRAFT" } as NewsModel;
const live = { publicationStatus: "PUBLISHED" } as NewsModel;

test("direct creation and status updates cannot publish without a review", async () => {
  await assert.rejects(newsService.create({
    title: "Synthetic", publicationStatus: "PUBLISHED",
  }), { status: 403 });
  await assert.rejects(newsService.update(draft, {
    publicationStatus: "PUBLISHED",
  }), { status: 403 });
});

test("live deletion requires a grant and status fields cannot withdraw", async () => {
  await assert.rejects(newsService.softDelete(live), { status: 403 });
  await assert.rejects(newsService.update(live, {
    publicationStatus: "DRAFT",
  }), { status: 403 });

});
