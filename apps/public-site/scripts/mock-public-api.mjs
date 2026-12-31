import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 8081);
const emptyList = (pageSize = 100) => ({
  data: [],
  meta: { page: 1, pageSize, total: 0 },
});
const stories = [
  {
    id: "8101", categoryId: null, category: null, title: "Synthetic homepage lead",
    author: "Test editor", content: "Synthetic article body.", thumbnailUrl: null,
    thumbnailAltText: null, thumbnailPublicId: null,
    metaDescription: "Fixture story selected as the homepage lead.", slug: "synthetic-homepage-lead",
    publicationStatus: "PUBLISHED", publishedAt: "2026-12-30T10:00:00.000Z",
    createdAt: "2026-12-29T10:00:00.000Z", updatedAt: "2026-12-30T10:00:00.000Z", deletedAt: null,
  },
  {
    id: "8102", categoryId: null, category: null, title: "Synthetic latest story two",
    author: "Test editor", content: "Synthetic article body.", thumbnailUrl: null,
    thumbnailAltText: null, thumbnailPublicId: null,
    metaDescription: "Second fixture story.", slug: "synthetic-latest-two",
    publicationStatus: "PUBLISHED", publishedAt: "2026-12-29T10:00:00.000Z",
    createdAt: "2026-12-28T10:00:00.000Z", updatedAt: "2026-12-29T10:00:00.000Z", deletedAt: null,
  },
  {
    id: "8103", categoryId: null, category: null, title: "Synthetic latest story three",
    author: "Test editor", content: "Synthetic article body.", thumbnailUrl: null,
    thumbnailAltText: null, thumbnailPublicId: null,
    metaDescription: "Third fixture story.", slug: "synthetic-latest-three",
    publicationStatus: "PUBLISHED", publishedAt: "2026-12-28T10:00:00.000Z",
    createdAt: "2026-12-27T10:00:00.000Z", updatedAt: "2026-12-28T10:00:00.000Z", deletedAt: null,
  },
  {
    id: "8104", categoryId: null, category: null, title: "Synthetic latest story four",
    author: "Test editor", content: "Synthetic article body.", thumbnailUrl: null,
    thumbnailAltText: null, thumbnailPublicId: null,
    metaDescription: "Fourth fixture story.", slug: "synthetic-latest-four",
    publicationStatus: "PUBLISHED", publishedAt: "2026-12-27T10:00:00.000Z",
    createdAt: "2026-12-26T10:00:00.000Z", updatedAt: "2026-12-27T10:00:00.000Z", deletedAt: null,
  },
];
// Keep the lead/latest no-thumbnail fixtures unchanged. This one is available
// only by detail lookup so its image cannot change homepage selection/counts.
const imageStory = {
  ...stories[3], id: "8105", slug: "synthetic-article-with-thumbnail",
  title: "Synthetic article with thumbnail",
  thumbnailUrl: "http://127.0.0.1:8081/fixtures/upload/v1/cover.png",
  thumbnailAltText: "Synthetic thumbnail",
};
const counts = { homepageProductRequests: 0, feedRequests: 0, leadRequests: 0 };

const server = createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  response.setHeader("content-type", "application/json; charset=utf-8");
  response.setHeader("cache-control", "no-store");

  if (/^\/fixtures\/upload\/(?:c_fill,w_(?:300|1200)\/)?v1\/cover\.png$/.test(path)) {
    response.setHeader("content-type", "image/png");
    response.writeHead(200).end(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0WQAAAAASUVORK5CYII=", "base64"));
    return;
  }

  if (path === "/health") {
    response.writeHead(200).end(JSON.stringify({ ok: true }));
    return;
  }

  if (path === "/__smoke-stats") {
    response.writeHead(200).end(JSON.stringify(counts));
    return;
  }

  if (path === "/api/v1/public/news/lead") {
    counts.leadRequests += 1;
    response.writeHead(200).end(JSON.stringify({ data: stories[0] }));
    return;
  }

  if (path === "/api/v1/public/news") {
    counts.feedRequests += 1;
    const pageSize = Number(new URL(request.url ?? "/", "http://127.0.0.1").searchParams.get("pageSize") ?? 20);
    response.writeHead(200).end(JSON.stringify({
      data: stories.slice(0, pageSize),
      meta: { page: 1, pageSize, total: stories.length },
    }));
    return;
  }

  const newsPath = path.match(/^\/api\/v1\/public\/news\/(?:slug\/)?([^/]+)$/);
  if (newsPath) {
    const key = decodeURIComponent(newsPath[1]);
    const story = [...stories, imageStory].find((item) => item.id === key || item.slug === key);
    response.writeHead(story ? 200 : 404).end(JSON.stringify(story ? { data: story } : { message: "synthetic story not found" }));
    return;
  }

  if (path === "/api/v1/public/news-categories") {
    response.writeHead(200).end(JSON.stringify(emptyList(100)));
    return;
  }

  if (path === "/api/v1/public/products") {
    const pageSize = new URL(request.url ?? "/", "http://127.0.0.1").searchParams.get("pageSize");
    if (pageSize === "4") counts.homepageProductRequests += 1;
    response.writeHead(200).end(JSON.stringify(emptyList(12)));
    return;
  }

  if (path === "/api/v1/public/product-categories") {
    response.writeHead(200).end(JSON.stringify(emptyList(100)));
    return;
  }

  response.writeHead(404).end(JSON.stringify({ message: "synthetic fixture has no route" }));
});

server.listen(port, "127.0.0.1");
