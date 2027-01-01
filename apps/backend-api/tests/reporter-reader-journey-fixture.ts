// Local synthetic storage and real API/DB; never use a live database or provider.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { storageAdapter } from "../src/modules/v1/media/storage-adapter";
import type { UploadResult } from "../src/modules/v1/media/storage-adapter";

async function main() {
  const db = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(process.env.NODE_ENV, "test");
  assert.equal(process.env.RBAC_TEST_DATABASE, "1");
  assert.equal(db.hostname, "127.0.0.1");
  assert.match(db.pathname, /^\/journey23_[a-z0-9_]+$/);
  const direct = new URL(process.env.DIRECT_URL ?? "");
  assert.equal(direct.hostname, "127.0.0.1");
  assert.equal(direct.port, db.port);
  assert.equal(direct.pathname, db.pathname);
  assert.equal(db.username, "app_role");
  const [role] = await prisma.$queryRaw<
    { current_user: string; rolsuper: boolean; rolbypassrls: boolean }[]
  >`SELECT current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`;
  assert.deepEqual(role, {
    current_user: "app_role",
    rolsuper: false,
    rolbypassrls: false,
  });
  const origin = "http://127.0.0.1:4185",
    base = "http://127.0.0.1:8185";
  const suffix = randomUUID().slice(0, 12);
  const writerRole = await fixtureRole("journey23_reporter_" + suffix, [
    "dashboard.view",
    "news.view",
    "news.create",
    "news.update",
    "news.upload",
    "news_categories.view",
  ]);
  const publisherRole = await fixtureRole("journey23_publisher_" + suffix, [
    "dashboard.view",
    "news.view",
    "news.update",
    "news.publish",
    "news_categories.view",
  ]);
  const staff = await Promise.all([
    fixtureUser([writerRole]),
    fixtureUser([publisherRole]),
  ]);
  const category = await prisma.newsCategory.create({
    data: {
      name: "Synthetic journey section",
      slug: "journey-" + suffix,
      status: true,
    },
  });
  const categoryId = String(category.id);
  env.PUBLIC_SITE_URL = "http://127.0.0.1:5173";
  env.REVALIDATE_SECRET = "synthetic-journey23-cache-secret-only";
  const password = "fixture-only-strong-password1",
    passwordHash = await bcrypt.hash(password, 4);
  await Promise.all(
    staff.map(({ user }) =>
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash, emailVerifiedAt: new Date() },
      }),
    ),
  );
  const credentials = staff.map(({ user }) => ({
    email: user.email,
    password,
  }));
  const app = createApp(),
    signed = new Set<string>(),
    stored = new Map<string, Buffer>();
  let corrupt = false,
    signCount = 0,
    destroyCount = 0;
  storageAdapter.signDirectUpload = ({ publicId }) => {
    signed.add(publicId);
    signCount++;
    return {
      uploadUrl: base + "/__journey23/provider",
      fields: { public_id: publicId },
    };
  };
  storageAdapter.findResource = async (
    publicId,
  ): Promise<UploadResult | null> => {
    const data = stored.get(publicId);
    return data
      ? {
          publicId,
          secureUrl:
            "https://assets.fixture.invalid/" + encodeURIComponent(publicId),
          format: "png",
          bytes: data.length,
        }
      : null;
  };
  storageAdapter.readHead = async (url, length) => {
    const publicId = decodeURIComponent(new URL(url).pathname.slice(1));
    return stored.get(publicId)!.subarray(0, length);
  };
  storageAdapter.destroy = async (publicId) => {
    stored.delete(publicId);
    destroyCount++;
  };
  const server = createServer(async (req, res) => {
    const path = new URL(req.url ?? "/", base).pathname;
    const json = (status: number, data: unknown) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Headers": "content-type",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      });
      res.end(JSON.stringify(data));
    };
    if (path === "/__journey23" && req.method === "GET")
      return json(200, {
        credentials,
        categoryId,
        categorySlug: category.slug,
        suffix,
        signCount,
        destroyCount,
        storedCount: stored.size,
      });
    if (path === "/__journey23" && req.method === "POST") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      corrupt = Boolean(JSON.parse(Buffer.concat(chunks).toString()).corrupt);
      return json(200, { ok: true });
    }
    if (path === "/__journey23/provider") {
      if (req.method === "OPTIONS") return json(204, null);
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk);
        const form = await new Response(Buffer.concat(chunks), {
          headers: { "Content-Type": String(req.headers["content-type"]) },
        }).formData();
        const publicId = String(form.get("public_id")),
          file = form.get("file");
        assert.ok(signed.has(publicId));
        assert.ok(file instanceof File);
        signed.delete(publicId);
        stored.set(
          publicId,
          corrupt
            ? Buffer.from("invalid image")
            : Buffer.from(await file.arrayBuffer()),
        );
        return json(200, { public_id: publicId });
      } catch {
        return json(400, { error: "Synthetic provider rejected upload" });
      }
    }
    app(req, res);
  });
  server.listen(8185, "127.0.0.1", () =>
    console.log("Synthetic reporter-to-reader API ready"),
  );
  process.on("SIGTERM", () =>
    server.close(() => {
      void prisma.$disconnect().then(() => process.exit(0));
    }),
  );
}
void main().catch(() => {
  console.error("Synthetic journey fixture startup failed");
  process.exit(1);
});
