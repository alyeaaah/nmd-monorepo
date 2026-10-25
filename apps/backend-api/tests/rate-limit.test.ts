import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import type { AddressInfo } from "node:net";
import { rateLimit, emailKey } from "../src/middlewares/rate-limit";

test("rate limiter enforces per-key buckets and sets Retry-After", async (t) => {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  app.post(
    "/login",
    rateLimit(
      { name: "test:ip", max: 5, window: "1 m", key: (req) => req.ip ?? null },
      { name: "test:email", max: 2, window: "1 m", key: emailKey },
    ),
    (_req, res) => res.status(401).json({ error: "nope" }),
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/login`;
  const post = (email: string, ip = "203.0.113.7") =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
      body: JSON.stringify({ email }),
    });

  assert.equal((await post("Victim@Example.com")).status, 401);
  assert.equal((await post("victim@example.com ")).status, 401);
  const limited = await post("VICTIM@example.com");
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) >= 1);

  // A different account from the same IP still has budget until the IP cap.
  assert.equal((await post("other@example.com")).status, 401);
  assert.equal((await post("third@example.com")).status, 401);
  assert.equal((await post("fourth@example.com")).status, 429); // 6th from this IP

  // Another client IP is unaffected.
  assert.equal((await post("fifth@example.com", "198.51.100.9")).status, 401);
});
