import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Client } from "pg";

assert.equal(process.env.NEWS_CATEGORY_SLUG_TEST_DATABASE, "1");
const connectionString = process.env.DIRECT_URL;
assert.equal(new URL(connectionString).hostname, "127.0.0.1");
const mode = process.argv[2];
const client = new Client({ connectionString });
await client.connect();
try {
  if (mode === "fixtures") {
    const { rows } = await client.query(`INSERT INTO news_categories (name, status, deleted_at) VALUES
      ('World News', true, NULL), ('World News 2', false, NULL),
      ('World News', true, '2020-01-01T00:00:00Z'), ('!!!', true, NULL),
      ('???', true, NULL), ('Café News', true, NULL), ('Cafe News', true, NULL)
      RETURNING id`);
    await client.query("INSERT INTO news (title, slug, category_id) VALUES ('Synthetic section association', 'synthetic-section-association', $1)", [rows[0].id]);
    console.log("PASS: created seven pre-migration synthetic categories and an article association");
  } else {
    assert.equal(mode, "verify");
    const snapshot = async () => (await client.query("SELECT id, name, slug, status, deleted_at FROM news_categories ORDER BY id")).rows;
    const rows = await snapshot();
    assert.equal(rows.length, 7);
    assert.deepEqual(rows.map(x => x.slug), ["world-news", "world-news-2", "world-news-3", "section", "section-2", "cafe-news", "cafe-news-2"]);
    assert.equal(rows[1].status, false);
    assert.ok(rows[2].deleted_at);
    const { rows: articles } = await client.query("SELECT category_id FROM news WHERE slug = 'synthetic-section-association'");
    assert.equal(articles[0].category_id, rows[0].id);
    await client.query("UPDATE news_categories SET name = 'Renamed section' WHERE id = $1", [rows[0].id]);
    const renamed = await snapshot();
    assert.equal(renamed[0].slug, rows[0].slug);
    const sql = await readFile(new URL("../prisma/migrations/20261231040000_news_category_slug/migration.sql", import.meta.url), "utf8");
    const backfill = sql.split("-- BEGIN CATEGORY SLUG BACKFILL")[1].split("-- END CATEGORY SLUG BACKFILL")[0];
    await client.query(backfill);
    assert.deepEqual(await snapshot(), renamed);
    await assert.rejects(client.query("INSERT INTO news_categories (name,slug) VALUES ('Duplicate','world-news-3')"), { code: "23505" });
    await assert.rejects(client.query("INSERT INTO news_categories (name,slug) VALUES ('Empty','')"), { code: "23514" });
    await assert.rejects(client.query("INSERT INTO news_categories (name) VALUES ('Missing slug')"), { code: "23502" });
    console.log("PASS: ID-order collisions, deleted reservations, fallback, accents, stable rename, rerun no-op, article assignment, uniqueness and shape constraints");
  }
} finally {
  await client.end();
}
