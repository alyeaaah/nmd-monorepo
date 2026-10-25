import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { spacePostShareSlug } from "@repo/shared-schema";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import {
  premiumContentService,
  slugifyTitle,
} from "../src/modules/v1/premium-contents/premium-contents.service";

test("slugifyTitle", () => {
  assert.equal(slugifyTitle("Héllo World: Part 2!"), "hello-world-part-2");
  assert.equal(slugifyTitle("???"), "");
});

test(
  "public share links on disposable PostgreSQL",
  {
    skip:
      process.env.RBAC_TEST_DATABASE === "1"
        ? false
        : "Set RBAC_TEST_DATABASE=1 with a localhost database to run this suite.",
  },
  async (t) => {
    const server = createApp().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/public/share-links`;
    t.after(async () => {
      server.close();
      await prisma.$disconnect();
    });

    await t.test("premium content gets an immutable title-timestamp slug", async () => {
      const created = await premiumContentService.create({
        type: "ARTICLE",
        title: "Share Me: Cardiology 101",
        publicationStatus: "DRAFT",
      } as never);
      assert.match(created.slug, /^share-me-cardiology-101-\d{10}$/);

      const draft = await fetch(`${base}/premium-contents/${created.slug}`);
      assert.equal(draft.status, 404, "unpublished content must not resolve");

      await prisma.premiumContent.update({
        where: { id: created.id },
        data: { publicationStatus: "PUBLISHED", publishedAt: new Date(), title: "Renamed" },
      });
      const res = await fetch(`${base}/premium-contents/${created.slug}`);
      assert.equal(res.status, 200);
      const { data } = (await res.json()) as { data: { targetPath: string; preview: { title: string } } };
      assert.equal(data.targetPath, `/dashboard/hcp/premium-content/${created.id}`);
      assert.equal(data.preview.title, "Renamed");

      const byId = await fetch(`${base}/premium-contents/${created.id}`);
      assert.equal(byId.status, 404, "bare ids never resolve");
    });

    await t.test("space posts resolve by <space-slug>-_-<uuid>", async () => {
      const mk = (accessType: "OPEN" | "INVITATION_ONLY") =>
        prisma.space.create({
          data: {
            name: `Space ${accessType}`,
            slug: `space-${accessType.toLowerCase().replace("_", "-")}-${randomUUID().slice(0, 8)}`,
            description: "d",
            thumbnailUrl: "https://res.cloudinary.com/x.png",
            accessType,
          },
        });
      const open = await mk("OPEN");
      const closed = await mk("INVITATION_ONLY");
      const post = await prisma.spacePost.create({
        data: {
          title: "Secret title",
          caption: "c",
          spaces: { create: [{ spaceId: open.id }, { spaceId: closed.id }] },
        },
      });

      const get = (slug: string) => fetch(`${base}/space-posts/${slug}`);
      const openRes = await get(spacePostShareSlug(open.slug, post.id));
      assert.equal(openRes.status, 200);
      const openBody = (await openRes.json()) as { data: { targetPath: string; preview: { title: string } | null } };
      assert.equal(openBody.data.preview?.title, "Secret title");
      assert.equal(openBody.data.targetPath, `/dashboard/hcp/spaces/${open.id}?postId=${post.id}`);

      const closedRes = await get(spacePostShareSlug(closed.slug, post.id));
      assert.equal(closedRes.status, 200);
      const closedBody = (await closedRes.json()) as { data: { preview: unknown } };
      assert.equal(closedBody.data.preview, null, "members-only titles never leak");

      assert.equal((await get(`${open.slug}-_-${randomUUID()}`)).status, 404);
      assert.equal((await get(`wrong-space-_-${post.id}`)).status, 404);
      assert.equal((await get(post.id)).status, 404, "bare ids never resolve");
    });
  },
);
