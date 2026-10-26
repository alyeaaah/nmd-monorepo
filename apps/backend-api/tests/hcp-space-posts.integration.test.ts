import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

test(
  "HCP space posts on disposable PostgreSQL",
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
    const role = await fixtureRole(`space_hcp_${suffix}`, [
      "spaces.view",
      "spaces.update",
    ]);
    const readRole = await fixtureRole(`space_read_${suffix}`, ["spaces.view"]);
    const hcp = await fixtureUser([role], "inactive", { hcpVerified: true });
    const reader = await fixtureUser([readRole]);
    const spaces = await Promise.all(
      (["OPEN", "REQUEST_TO_JOIN", "INVITATION_ONLY", "OPEN"] as const).map(
        (accessType, index) =>
          prisma.space.create({
            data: {
              name: `Space ${index}`,
              slug: `hcp-${suffix}-${index}`,
              description: "Test space",
              thumbnailUrl: "https://example.com/space.png",
              accessType,
            },
          }),
      ),
    );
    const [open, restricted, privateSpace, other] = spaces;
    const cross = await prisma.spacePost.create({
      data: {
        title: "Shared post",
        caption: "A clinical discussion",
        createdById: hcp.user.id,
        spaces: {
          create: [open, privateSpace].map((space) => ({ spaceId: space.id })),
        },
        attachments: {
          create: [
            {
              type: "PDF",
              url: "https://example.com/case.pdf",
              publicId: "case.pdf",
              fileName: "case.pdf",
              mimeType: "application/pdf",
              sizeBytes: 100,
              sortOrder: 0,
            },
          ],
        },
      },
    });
    const privatePost = await prisma.spacePost.create({
      data: {
        title: "Restricted post",
        caption: "For approved members",
        spaces: { create: { spaceId: restricted.id } },
      },
    });
    const newer = await prisma.spacePost.create({
      data: {
        title: "Newest",
        caption: "A new post",
        createdAt: new Date(Date.now() + 1000),
        spaces: { create: { spaceId: open.id } },
      },
    });
    const server = createApp().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
    const request = async (
      path: string,
      token: string | undefined = hcp.token,
      method = "GET",
      body?: unknown,
    ) => {
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: response.status, body: (await response.json()) as any };
    };
    const member = async (
      spaceId: string,
      status: "ACTIVE" | "PENDING" | "INVITED" | "REMOVED",
    ) =>
      prisma.spaceMembership.upsert({
        where: { spaceId_userId: { spaceId, userId: hcp.user.id } },
        create: {
          spaceId,
          userId: hcp.user.id,
          source: "JOIN_REQUEST",
          status,
        },
        update: { status },
      });
    try {
      await t.test(
        "open-space browsing does not require admin permissions and hides private tags",
        async () => {
          assert.equal(
            (await request(`/hcp/spaces/${open.id}`, "")).status,
            401,
          );
          assert.equal((await request("/admin/posts")).status, 403);
          const detail = await request(`/hcp/spaces/${open.id}`);
          assert.equal(detail.status, 200);
          assert.equal(detail.body.data.canReadPosts, true);
          assert.equal(detail.body.data.canInteract, false);
          const feed = await request(`/hcp/spaces/${open.id}/posts`);
          assert.equal(feed.status, 200);
          assert.equal(feed.body.meta.total, 2);
          assert.equal(feed.body.data[0].id, newer.id);
          assert.deepEqual(
            feed.body.data
              .find((post: any) => post.id === cross.id)
              .spaces.map((space: any) => space.id),
            [open.id],
          );
          assert.equal(
            feed.body.data.find((post: any) => post.id === cross.id)
              .attachments[0].fileName,
            "case.pdf",
          );
          assert.equal(
            (await request(`/hcp/spaces/${open.id}/posts?postId=${cross.id}`))
              .body.meta.total,
            1,
          );
          assert.equal(
            (await request(`/hcp/spaces/${open.id}/posts?page=2&pageSize=1`))
              .body.data[0].id,
            cross.id,
          );
          assert.equal(
            (await request(`/hcp/spaces/${open.id}/posts?sort=invalid`)).status,
            400,
          );
          assert.equal((await request("/hcp/spaces/not-a-uuid")).status, 400);
        },
      );
      await t.test(
        "unjoined users cannot interact; joining enables likes and comments",
        async () => {
          assert.equal(
            (
              await request(
                `/hcp/spaces/${open.id}/posts/${cross.id}/like`,
                hcp.token,
                "PUT",
              )
            ).status,
            403,
          );
          assert.equal(
            (
              await request(
                `/hcp/spaces/${open.id}/posts/${cross.id}/comments`,
                hcp.token,
                "POST",
                { body: "No membership" },
              )
            ).status,
            403,
          );
          assert.equal(
            (await request(`/hcp/spaces/${open.id}/join`, hcp.token, "POST"))
              .status,
            201,
          );
          assert.equal(
            (await request(`/hcp/spaces/${open.id}`)).body.data.canInteract,
            true,
          );
          await request(
            `/hcp/spaces/${open.id}/posts/${cross.id}/like`,
            hcp.token,
            "PUT",
          );
          await request(
            `/hcp/spaces/${open.id}/posts/${cross.id}/like`,
            hcp.token,
            "PUT",
          );
          const feed = await request(
            `/hcp/spaces/${open.id}/posts?sort=trending`,
          );
          assert.equal(feed.body.data[0].id, cross.id);
          assert.equal(feed.body.data[0].likeCount, 1);
          assert.equal(feed.body.data[0].likedByMe, true);
          const comment = await request(
            `/hcp/spaces/${open.id}/posts/${cross.id}/comments`,
            hcp.token,
            "POST",
            { body: " Useful case " },
          );
          assert.equal(comment.status, 201);
          assert.equal(comment.body.data.body, "Useful case");
          assert.equal(
            (await request(`/hcp/spaces/${open.id}/posts/${cross.id}/comments`))
              .body.meta.total,
            1,
          );
          assert.equal(
            (
              await request(
                `/hcp/spaces/${open.id}/posts/${cross.id}/comments`,
                hcp.token,
                "POST",
                { body: "  " },
              )
            ).status,
            400,
          );
          assert.equal(
            (
              await request(
                `/hcp/spaces/${open.id}/posts/${cross.id}/like`,
                reader.token,
                "PUT",
              )
            ).status,
            403,
          );
          assert.equal(
            (
              await request(
                `/hcp/spaces/${other.id}/posts/${cross.id}/comments`,
              )
            ).status,
            404,
          );
          assert.equal(
            (
              await request(
                `/hcp/spaces/${other.id}/posts/${cross.id}/like`,
                hcp.token,
                "PUT",
              )
            ).status,
            403,
          );
          await request(
            `/hcp/spaces/${open.id}/posts/${cross.id}/like`,
            hcp.token,
            "DELETE",
          );
          assert.equal(
            (await request(`/hcp/spaces/${open.id}/posts?postId=${cross.id}`))
              .body.data[0].likeCount,
            0,
          );
        },
      );
      await t.test(
        "restricted spaces require active membership, including direct comment URLs",
        async () => {
          assert.equal(
            (await request(`/hcp/spaces/${restricted.id}`)).body.data
              .canReadPosts,
            false,
          );
          for (const status of ["PENDING", "REMOVED"] as const) {
            await member(restricted.id, status);
            assert.equal(
              (await request(`/hcp/spaces/${restricted.id}/posts`)).status,
              403,
            );
            assert.equal(
              (
                await request(
                  `/hcp/spaces/${restricted.id}/posts/${privatePost.id}/comments`,
                )
              ).status,
              403,
            );
          }
          await member(restricted.id, "ACTIVE");
          assert.equal(
            (await request(`/hcp/spaces/${restricted.id}/posts`)).body.data[0]
              .id,
            privatePost.id,
          );
          assert.equal(
            (await request(`/hcp/spaces/${privateSpace.id}`)).status,
            404,
          );
          await member(privateSpace.id, "INVITED");
          assert.equal(
            (await request(`/hcp/spaces/${privateSpace.id}`)).body.data
              .canReadPosts,
            false,
          );
          assert.equal(
            (await request(`/hcp/spaces/${privateSpace.id}/posts`)).status,
            403,
          );
          await request(
            `/hcp/spaces/${privateSpace.id}/join`,
            hcp.token,
            "POST",
          );
          assert.equal(
            (await request(`/hcp/spaces/${privateSpace.id}/posts`)).body.data[0]
              .id,
            cross.id,
          );
          assert.equal(
            (await request(`/hcp/spaces/${open.id}/posts?postId=${cross.id}`))
              .body.data[0].spaces.length,
            2,
          );
          await prisma.space.update({
            where: { id: privateSpace.id },
            data: { status: "INACTIVE" },
          });
          assert.equal(
            (await request(`/hcp/spaces/${privateSpace.id}/posts`)).status,
            404,
          );
        },
      );
      await t.test(
        "deleted posts and inactive spaces cannot be read or interacted with",
        async () => {
          await prisma.spacePost.update({
            where: { id: cross.id },
            data: { deletedAt: new Date() },
          });
          assert.equal(
            (await request(`/hcp/spaces/${open.id}/posts?postId=${cross.id}`))
              .body.meta.total,
            0,
          );
          assert.equal(
            (await request(`/hcp/spaces/${open.id}/posts/${cross.id}/comments`))
              .status,
            404,
          );
          assert.equal(
            (
              await request(
                `/hcp/spaces/${open.id}/posts/${cross.id}/like`,
                hcp.token,
                "PUT",
              )
            ).status,
            404,
          );
          await prisma.space.update({
            where: { id: open.id },
            data: { deletedAt: new Date() },
          });
          assert.equal((await request(`/hcp/spaces/${open.id}`)).status, 404);
        },
      );
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
      await prisma.spacePost.deleteMany({
        where: { id: { in: [cross.id, newer.id, privatePost.id] } },
      });
      await prisma.space.deleteMany({
        where: { id: { in: spaces.map((space) => space.id) } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: [hcp.user.id, reader.user.id] } },
      });
      await prisma.role.deleteMany({
        where: { id: { in: [role.id, readRole.id] } },
      });
      await prisma.$disconnect();
    }
  },
);
