const http = require("node:http");
if (process.env.NMDC_READER_FIXTURE !== "1")
  throw Error("Explicit local fixture opt-in required");
const now = "2027-01-01T00:00:00.000Z";
const cats = [
  ["1", "nasional", "Nasional"],
  ["2", "teknologi", "Teknologi dengan nama rubrik panjang untuk uji"],
  ["3", "ekonomi", "Ekonomi"],
].map(([id, slug, name]) => ({
  id,
  slug,
  name,
  description: null,
  status: true,
  createdAt: now,
  updatedAt: now,
  deletedAt: null,
}));
const stories = [1, 2, 3, 4, 5].map((id) => ({
  id: String(id),
  categoryId: id === 5 ? "3" : "1",
  category: id === 5 ? cats[2] : cats[0],
  title: "Berita sintetis " + id,
  author: "Penulis uji",
  excerpt: "Ringkasan artikel " + id,
  thumbnailUrl: id === 4 ? "http://127.0.0.1:8081/broken.png" : null,
  thumbnailAltText: id === 4 ? "Foto yang tidak tersedia" : null,
  metaDescription: "Ringkasan berita " + id,
  slug: "cerita-" + id,
  publicationStatus: "PUBLISHED",
  publishedAt: now,
  createdAt: now,
  updatedAt: now,
  deletedAt: null,
  hasGallery: id === 1,
  thumbnailPublicId: null,
  content:
    id === 2
      ? "<p>Artikel pendek tanpa subjudul.</p>"
      : "<p>Pembuka berita yang aman <strong>dan lengkap</strong>.</p><h2>Subjudul berita</h2><p>Paragraf setelah subjudul.</p>",
}));
function fixture(port, mode) {
  http
    .createServer((req, res) => {
      const u = new URL(req.url, "http://localhost"),
        path = u.pathname,
        p = u.searchParams;
      let value = null,
        rows,
        status = 200;
      const empty = mode === "empty" || mode === "no-rubrics",
        partial = mode === "partial";
      if (path === "/api/v1/public/news") {
        if (
          partial &&
          (p.get("mediaFormat") || p.get("categoryId") === "2" || p.get("q"))
        ) {
          status = 500;
          value = { error: "synthetic outage" };
        } else {
          rows = (empty ? [] : stories)
            .filter(
              (s) =>
                (!p.get("categoryId") ||
                  s.categoryId === p.get("categoryId")) &&
                (!p.get("mediaFormat") || s.hasGallery) &&
                (!p.get("q") ||
                  s.title.toLowerCase().includes(p.get("q").toLowerCase())),
            )
            .reverse();
          const page = +p.get("page") || 1,
            pageSize = +p.get("pageSize") || 20;
          value = {
            data: rows.slice((page - 1) * pageSize, page * pageSize),
            meta: { page, pageSize, total: rows.length },
          };
        }
      } else if (
        path === "/api/v1/public/news/lead" ||
        path === "/api/v1/public/news/breaking"
      )
        value = { data: null };
      else if (path === "/api/v1/public/news-categories")
        value = {
          data: mode === "no-rubrics" ? [] : cats,
          meta: {
            page: 1,
            pageSize: 100,
            total: mode === "no-rubrics" ? 0 : cats.length,
          },
        };
      else if (path.startsWith("/api/v1/public/news-categories/")) {
        let c = cats.find((c) => c.slug === path.split("/").at(-1));
        if (c && mode !== "no-rubrics") value = { data: c };
      } else if (path === "/api/v1/public/news/slug/outage-article") {
        status = 500;
        value = { error: "synthetic upstream failure" };
      } else if (path.startsWith("/api/v1/public/news/slug/")) {
        let a = stories.find((a) => a.slug === path.split("/").at(-1));
        if (a && !empty) value = { data: a };
      } else if (path === "/api/v1/public/catalog-settings")
        value = { data: { showProducts: mode === "empty" } };
      else if (
        path === "/api/v1/public/products" ||
        path === "/api/v1/public/product-categories"
      )
        value = { data: [], meta: { page: 1, pageSize: 20, total: 0 } };
      if (!value) {
        status = 404;
        value = { error: "not found" };
      }
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.end(JSON.stringify(value));
    })
    .listen(port, "127.0.0.1");
}
fixture(8081, "populated");
fixture(8082, "empty");
fixture(8083, "partial");
fixture(8084, "no-rubrics");
