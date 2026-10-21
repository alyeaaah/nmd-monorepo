import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { storageAdapter } from "../src/modules/v1/media/storage-adapter";

// Run only against an explicitly selected disposable localhost database.
test(
  "Post Management API on disposable PostgreSQL",
  {
    skip:
      process.env.POSTS_TEST_DATABASE !== "1"
        ? "Set POSTS_TEST_DATABASE=1 with a disposable localhost database"
        : false,
  },
  async (t) => {
    assert.ok(
      ["localhost", "127.0.0.1"].includes(
        new URL(process.env.DATABASE_URL!).hostname,
      ),
    );
    const suffix = randomUUID().slice(0, 8);
    const fullRole = await fixtureRole(`post_admin_${suffix}`, [
      "post_management.view",
      "post_management.create",
      "post_management.update",
      "post_management.delete",
    ]);
    const viewerRole = await fixtureRole(`post_viewer_${suffix}`, [
      "post_management.view",
    ]);
    const hcpRole = await fixtureRole(`post_hcp_${suffix}`, [
      "spaces.view",
      "spaces.update",
    ]);
    const creator = await fixtureUser([fullRole]);
    const viewer = await fixtureUser([viewerRole]);
    const hcp = await fixtureUser([hcpRole]);
    const spaces = await Promise.all(
      ["clinical", "obgyn"].map((slug) =>
        prisma.space.create({
          data: {
            name: `${slug} ${suffix}`,
            slug: `${slug}-${suffix}`,
            description: "Test space",
            thumbnailUrl: "https://example.com/cover.jpg",
            accessType: "OPEN",
            status: "ACTIVE",
          },
        }),
      ),
    );
    const server = createApp().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/admin`;
    const request = async (
      path: string,
      token?: string,
      method = "GET",
      body?: unknown,
    ) => {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: response.status, body: (await response.json()) as any };
    };
    const postIds: string[] = [];
    const originalUpload = storageAdapter.upload;
    const input = {
      spaceIds: spaces.map((space) => space.id),
      title: "Clinical case",
      caption: "Cross-space discussion",
      attachments: [
        {
          type: "PDF",
          url: "https://example.com/case.pdf",
          publicId: "test/case.pdf",
          fileName: "case.pdf",
          mimeType: "application/pdf",
          sizeBytes: 1200,
          sortOrder: 0,
        },
        {
          type: "IMAGE",
          url: "https://example.com/case.jpg",
          publicId: "test/case.jpg",
          fileName: "case.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 2400,
          sortOrder: 1,
        },
      ],
    };
    try {
      await t.test("admin-only permissions and validation", async () => {
        assert.equal((await request("/posts")).status, 401);
        assert.equal((await request("/posts", hcp.token)).status, 403);
        assert.equal(
          (await request("/posts", viewer.token, "POST", input)).status,
          403,
        );
        assert.equal(
          (
            await request("/posts", creator.token, "POST", {
              ...input,
              spaceIds: [randomUUID()],
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await request("/posts", creator.token, "POST", {
              ...input,
              spaceIds: [spaces[0].id, spaces[0].id],
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await request(
              "/posts?from=2026-10-21T00:00:00Z&to=2026-10-20T00:00:00Z",
              creator.token,
            )
          ).status,
          400,
        );
        assert.equal(
          (await request("/posts/not-a-uuid/comments", creator.token)).status,
          400,
        );
      });
      const created = await request("/posts", creator.token, "POST", input);
      assert.equal(created.status, 201);
      const id = created.body.data.id;
      postIds.push(id);
      await t.test(
        "one post belongs to multiple spaces and supports search, dates, pagination, and sharing",
        async () => {
          assert.equal(created.body.data.spaces.length, 2);
          assert.equal(created.body.data.attachments.length, 2);
          assert.equal(created.body.data.author.id, creator.user.id);
          for (const space of spaces) {
            const result = await request(
              `/posts?spaceId=${space.id}`,
              viewer.token,
            );
            assert.equal(result.body.meta.total, 1);
            assert.equal(result.body.data[0].id, id);
          }
          assert.equal(
            (await request(`/posts?q=${spaces[0].slug}`, viewer.token)).body
              .meta.total,
            1,
          );
          assert.equal(
            (await request("/posts?q=does-not-exist", viewer.token)).body.meta
              .total,
            0,
          );
          assert.equal(
            (await request("/posts?to=2000-01-01T00:00:00Z", viewer.token)).body
              .meta.total,
            0,
          );
          assert.equal(
            (await request("/posts?page=2&pageSize=1", viewer.token)).body.data
              .length,
            0,
          );
          assert.equal(
            (await request(`/posts?postId=${id}`, viewer.token)).body.data[0]
              .id,
            id,
          );
          assert.equal(
            (await request("/posts/spaces", creator.token)).body.data.length,
            2,
          );
        },
      );
      await t.test(
        "reuse upload endpoint, byte validation, and raw PDF format",
        async () => {
          storageAdapter.upload = async (file) => ({
            publicId: file.publicId,
            secureUrl: `https://example.com/${file.publicId}`,
            format: undefined as unknown as string,
            bytes: file.buffer.length,
          });
          const upload = async (
            token: string,
            bytes: string,
            name: string,
            type: string,
          ) => {
            const form = new FormData();
            form.append("file", new Blob([bytes], { type }), name);
            const response = await fetch(`${base}/media/medical-attachments`, {
              method: "POST",
              headers: { Authorization: `Bearer ${token}` },
              body: form,
            });
            return {
              status: response.status,
              body: (await response.json()) as any,
            };
          };
          assert.equal(
            (
              await upload(
                viewer.token,
                "%PDF-1.4",
                "case.pdf",
                "application/pdf",
              )
            ).status,
            403,
          );
          const pdf = await upload(
            creator.token,
            "%PDF-1.4 test document",
            "case.pdf",
            "application/pdf",
          );
          assert.equal(pdf.status, 201);
          assert.equal(pdf.body.data.format, "pdf");
          assert.equal(
            (
              await upload(
                creator.token,
                "invalid PDF bytes",
                "fake.pdf",
                "application/pdf",
              )
            ).status,
            415,
          );
          storageAdapter.upload = originalUpload;
        },
      );
      await t.test(
        "likes are idempotent and comments can be moderated",
        async () => {
          assert.equal(
            (await request(`/posts/${id}/like`, viewer.token, "PUT")).status,
            403,
          );
          await Promise.all([
            request(`/posts/${id}/like`, creator.token, "PUT"),
            request(`/posts/${id}/like`, creator.token, "PUT"),
          ]);
          const liked = (await request(`/posts?postId=${id}`, creator.token))
            .body.data[0];
          assert.equal(liked.likeCount, 1);
          assert.equal(liked.likedByMe, true);
          assert.equal(
            (await request(`/posts?postId=${id}`, viewer.token)).body.data[0]
              .likedByMe,
            false,
          );
          const comment = await request(
            `/posts/${id}/comments`,
            creator.token,
            "POST",
            { body: " Helpful case " },
          );
          assert.equal(comment.status, 201);
          assert.equal(comment.body.data.body, "Helpful case");
          assert.equal(
            (await request(`/posts?postId=${id}`, creator.token)).body.data[0]
              .commentCount,
            1,
          );
          const other = await request("/posts", creator.token, "POST", {
            ...input,
            title: "Another post",
          });
          postIds.push(other.body.data.id);
          assert.equal(
            (
              await request(
                `/posts/${other.body.data.id}/comments/${comment.body.data.id}`,
                creator.token,
                "DELETE",
              )
            ).status,
            404,
          );
          assert.equal(
            (
              await request(
                `/posts/${id}/comments/${comment.body.data.id}`,
                viewer.token,
                "DELETE",
              )
            ).status,
            403,
          );
          assert.equal(
            (
              await request(
                `/posts/${id}/comments/${comment.body.data.id}`,
                creator.token,
                "DELETE",
              )
            ).status,
            200,
          );
          assert.equal(
            (await request(`/posts/${id}/comments`, creator.token)).body.meta
              .total,
            0,
          );
          assert.equal(
            (
              await prisma.spacePostComment.findUniqueOrThrow({
                where: { id: comment.body.data.id },
              })
            ).deletedById,
            creator.user.id,
          );
          await request(`/posts/${id}/like`, creator.token, "DELETE");
          assert.equal(
            (await request(`/posts?postId=${id}`, creator.token)).body.data[0]
              .likeCount,
            0,
          );
        },
      );
      await t.test(
        "soft-deleted posts disappear from every space and reject interactions",
        async () => {
          assert.equal(
            (await request(`/posts/${id}`, creator.token, "DELETE")).status,
            200,
          );
          assert.ok(
            (await prisma.spacePost.findUniqueOrThrow({ where: { id } }))
              .deletedAt,
          );
          assert.equal(
            (await request(`/posts?postId=${id}`, viewer.token)).body.meta
              .total,
            0,
          );
          assert.equal(
            (await request(`/posts/${id}/like`, creator.token, "PUT")).status,
            404,
          );
          assert.equal(
            (await request(`/posts/${id}/comments`, viewer.token)).status,
            404,
          );
        },
      );
    } finally {
      storageAdapter.upload = originalUpload;
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
      await prisma.spacePost.deleteMany({ where: { id: { in: postIds } } });
      await prisma.space.deleteMany({
        where: { id: { in: spaces.map((space) => space.id) } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: [creator.user.id, viewer.user.id, hcp.user.id] } },
      });
      await prisma.role.deleteMany({
        where: { id: { in: [fullRole.id, viewerRole.id, hcpRole.id] } },
      });
      await prisma.$disconnect();
    }
  },
);
