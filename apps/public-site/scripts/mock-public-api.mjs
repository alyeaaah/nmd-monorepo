import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 8081);
const emptyList = (pageSize = 100) => ({
  data: [],
  meta: { page: 1, pageSize, total: 0 },
});

const server = createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  response.setHeader("content-type", "application/json; charset=utf-8");
  response.setHeader("cache-control", "no-store");

  if (path === "/health") {
    response.writeHead(200).end(JSON.stringify({ ok: true }));
    return;
  }

  if (path === "/api/v1/public/news") {
    response.writeHead(200).end(JSON.stringify(emptyList(9)));
    return;
  }

  if (path === "/api/v1/public/news-categories") {
    response.writeHead(200).end(JSON.stringify(emptyList(100)));
    return;
  }

  if (path === "/api/v1/public/products") {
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
