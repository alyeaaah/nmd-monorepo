import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Client } from "pg";

const mode = process.argv[2];
const connectionString = process.env.DIRECT_URL;
assert.ok(connectionString && new URL(connectionString).hostname === "127.0.0.1");
assert.equal(process.env.NEWS_REVISION_TEST_DATABASE, "1");
const client = new Client({ connectionString });
await client.connect();
try {
  if (mode === "fixtures") {
    await client.query(`
      INSERT INTO news (title, author, slug, content, meta_description, publication_status, published_at, deleted_at)
      VALUES
        ('Fixture live', 'Byline', 'fixture-live', '<p>Live</p>', 'Summary', 'PUBLISHED', '2020-01-01T00:00:00Z', NULL),
        ('Fixture draft', NULL, 'fixture-draft', '<p>Private</p>', NULL, 'DRAFT', NULL, NULL),
        ('Fixture deleted', NULL, 'fixture-deleted', '<p>Deleted</p>', NULL, 'PUBLISHED', '2020-01-01T00:00:00Z', '2020-02-01T00:00:00Z'),
        ('Fixture ID only', NULL, NULL, '<p>ID route</p>', NULL, 'PUBLISHED', '2020-01-01T00:00:00Z', NULL);
    `);
  } else {
    assert.equal(mode, "verify");
    const snapshots = async () => (await client.query(`
      SELECT n.id, n.slug, n.live_revision_version, n.deleted_at, n.published_at,
        r.version, r.status, r.baseline_import, r.author_user_id, r.gallery,
        ROW(n.title, n.author, n.category_id, n.thumbnail_url, n.thumbnail_public_id,
          n.content, n.meta_description, n.created_at, n.updated_at)
        IS NOT DISTINCT FROM
        ROW(r.title, r.author, r.category_id, r.thumbnail_url, r.thumbnail_public_id,
          r.content, r.meta_description, r.created_at, r.updated_at) AS same_content
      FROM news n JOIN news_revisions r ON r.news_id = n.id ORDER BY n.id
    `)).rows;
    const before = await snapshots();
    assert.equal(before.length, 4);
    assert.deepEqual(before.map(row => row.slug), ["fixture-live", "fixture-draft", "fixture-deleted", null]);
    assert.deepEqual(before.map(row => row.status), ["APPROVED", "DRAFT", "DRAFT", "APPROVED"]);
    assert.deepEqual(before.map(row => row.live_revision_version), [1, null, null, 1]);
    assert.deepEqual(before.map(row => row.published_at?.toISOString() ?? null), [
      "2020-01-01T00:00:00.000Z", null, "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z",
    ]);
    assert.equal(before[2].deleted_at.toISOString(), "2020-02-01T00:00:00.000Z");
    assert.ok(before.every(row => row.version === 1 && row.baseline_import && row.same_content &&
      row.author_user_id === null && row.gallery.length === 0));
    const migration = await readFile(new URL(
      "../prisma/migrations/20261231010000_news_revisions/migration.sql", import.meta.url,
    ), "utf8");
    const backfill = migration.split("-- BEGIN NEWS REVISION BACKFILL")[1].split("-- END NEWS REVISION BACKFILL")[0];
    for (let attempt = 0; attempt < 2; attempt++) {
      await client.query(backfill);
      assert.deepEqual(await snapshots(), before);
    }
    await client.query("UPDATE news_revisions SET version = 2 WHERE news_id = $1", [before[1].id]);
    await assert.rejects(client.query("UPDATE news SET live_revision_version = 2 WHERE id = $1", [before[0].id]), { code: "23503" });
    await client.query("SET ROLE app_role");
    assert.equal((await client.query("SELECT * FROM news_revisions")).rowCount, 4);
    await client.query("UPDATE news_revisions SET title = title WHERE news_id = $1", [before[1].id]);
    await client.query("RESET ROLE");
    for (const role of ["anon", "authenticated"]) {
      await client.query(`SET ROLE ${role}`);
      await assert.rejects(client.query("SELECT * FROM news_revisions"), { code: "42501" });
      await client.query("RESET ROLE");
    }
    const { newsService } = await import("../src/modules/v1/news/news.service.ts");
    const { prisma } = await import("../src/config/prisma.ts");
    try {
      assert.equal((await newsService.findPublicBySlug("fixture-live"))?.content, "<p>Live</p>");
      assert.equal((await newsService.findPublicById(before[3].id))?.content, "<p>ID route</p>");
      assert.equal(await newsService.findPublicBySlug("fixture-draft"), null);
      assert.equal(await newsService.findPublicBySlug("fixture-deleted"), null);
    } finally {
      await prisma.$disconnect();
    }
    console.log("PASS: four fixture snapshots, two backfill reruns, pointer FK, runtime/reader ACL and existing public reads");
  }
} finally {
  await client.end();
}
