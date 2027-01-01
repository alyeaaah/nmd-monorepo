import { enableCatalogForTest } from "./catalog-setting.fixtures";
import { isRetiredNmdPermission } from "@repo/shared-schema";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import {
  permissionAssignmentSchema,
  permissionCodes,
} from "@repo/shared-schema";
import type { Role } from "../src/generated/prisma/client";
import { resolveAuthContextForUserId } from "../src/middlewares/require-auth";


const roleWithPermissions = {
  rolePermissions: true,
} as const;

async function loadRole(name: string): Promise<Role> {
  return prisma.role.findUniqueOrThrow({ where: { name } });
}

async function loadRoleWithPermissions(name: string) {
  return prisma.role.findUniqueOrThrow({
    where: { name },
    include: roleWithPermissions,
  });
}

test(
  "RBAC API integration on disposable PostgreSQL",
  {
    skip:
      process.env.RBAC_TEST_DATABASE === "1"
        ? false
        : "Set RBAC_TEST_DATABASE=1 with a localhost database to run this suite.",
  },
  async (t) => {
    assert.ok(
      ["127.0.0.1", "localhost"].includes(
        new URL(process.env.DATABASE_URL ?? "").hostname,
      ),
    );
    assert.equal(process.env.RBAC_TEST_DATABASE, "1");
    await prisma.$connect();
    await enableCatalogForTest(t);
    const server = createApp().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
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

    try {
      const suffix = randomUUID().slice(0, 8);
      const adminRole = await loadRole("admin");
      const superAdminRole = await loadRoleWithPermissions("superadmin");
      const defaultRole = await loadRole("nmd_access"); // historical fixture only
      const neutralRole = await fixtureRole(`no_grants_${suffix}`, []);
      const viewerRole = await fixtureRole(`viewer_${suffix}`, [
        "products.view",
      ]);
      const editorRole = await fixtureRole(`editor_${suffix}`, [
        "products.view",
        "products.update",
      ]);
      const categoryRole = await fixtureRole(`category_${suffix}`, [
        "product_categories.view",
      ]);
      const inactiveRole = await fixtureRole(
        `inactive_${suffix}`,
        ["products.view"],
        false,
      );
      const { user: adminA, token: adminTokenA } = await fixtureUser([
        adminRole,
      ]);
      const { user: adminB } = await fixtureUser([adminRole]);
      const { user: superAdminActor, token: superAdminActorToken } =
        await fixtureUser([superAdminRole]);
      const { token: viewerToken } = await fixtureUser([viewerRole]);
      const { token: editorToken } = await fixtureUser([editorRole]);
      const { token: multiToken } = await fixtureUser([
        viewerRole,
        categoryRole,
      ]);
      const { token: inactiveToken } = await fixtureUser([inactiveRole]);
      const { token: waitingStaffToken } = await fixtureUser(
        [viewerRole],
        "waiting",
      );
      const { token: disabledStaffToken } = await fixtureUser(
        [viewerRole],
        "inactive",
      );
      const { token: noGrantToken } = await fixtureUser([defaultRole]);

      await t.test("news publication gates protect public rows and allow draft work", async () => {
        const path = "/api/v1/admin/news";
        const reporter = await fixtureRole(`reporter_${suffix}`, [
          "news.view", "news.create", "news.update",
        ]);
        const publisher = await loadRoleWithPermissions("publishing_editor");
        assert.deepEqual(publisher.rolePermissions.map(g => g.permissionCode).sort(),
          ["media_assets.update", "media_assets.view", "news.publish", "news.update", "news.upload", "news.view"]);
        const { token: reporterToken } = await fixtureUser([reporter]);
        const { token: editor } = await fixtureUser([reporter, publisher]);
        const { token: disabled } = await fixtureUser([reporter, publisher], "inactive");
        const { token: publisherOnly } = await fixtureUser([publisher]);
        const { token: editorWithDelete } = await fixtureUser([publisher, adminRole]);
        const category = await prisma.newsCategory.create({ data: { name: `News ${suffix}`, slug: `news-${suffix}`, status: true } });
        const title = `Synthetic publication ${suffix}`;
        const payload = { title, categoryId: String(category.id), content: "<p>Fixture text</p>",
          author: "Synthetic writer", metaDescription: `ApprovedSummary${suffix}`, thumbnailUrl: "https://example.test/cover.png" };
        const live = await prisma.news.create({ data: {
          slug: `fixture-live-${suffix}`,
          ...payload, categoryId: category.id, publicationStatus: "PUBLISHED", publishedAt: new Date(),
        } });
        await prisma.newsRevision.create({ data: {
          ...payload, categoryId: category.id, newsId: live.id, version: 1, status: "APPROVED", baselineImport: true,
        } });
        await prisma.news.update({ where: { id: live.id }, data: { liveRevisionVersion: 1 } });
        const publicPath = "/api/v1/public/news";
        const readPublic = async () => Promise.all([
          request(publicPath), request(`${publicPath}/${live.id}`),
          request(`${publicPath}/slug/${live.slug}`),
          request(`${publicPath}?categoryId=${category.id}`),
          request(`${publicPath}?q=ApprovedSummary${suffix}`),
        ]);
        const publicBefore = await readPublic();
        assert.ok(publicBefore.every(row => row.status === 200));
        assert.equal(publicBefore[1].body.data.title, title);
        assert.equal(publicBefore[4].body.meta.total, 1);
        assert.equal(publicBefore[1].body.data.revisionVersion, undefined);
        const livePath = `${path}/${live.id}`;
        const created = await request(path, reporterToken, "POST", { ...payload, title: `${title} draft` });
        assert.equal(created.status, 201, JSON.stringify(created.body));
        const draftPath = `${path}/${created.body.data.id}`;
        const updated = await request(draftPath, reporterToken, "PATCH", { content: "<p>Draft edit</p>", expectedRevisionVersion: 1 });
        assert.equal(updated.status, 200);
        assert.equal(updated.body.data.publicationStatus, "DRAFT");

        for (const [actor, token, denied] of [
          ["reporter", reporterToken, 403], ["editor", editor, 403],
          ["admin without publish", adminTokenA, 403], ["disabled", disabled, 403],
          ["unauthenticated", undefined, 401],
        ] as const) {
          const cases = [
            ["POST", path, { ...payload, publicationStatus: "PUBLISHED" }],
            ["PUT", draftPath, { publicationStatus: "PUBLISHED" }],
            ["PATCH", draftPath, { publicationStatus: "PUBLISHED" }],
            ["POST", `${draftPath}/publish`, payload],
          ] as const;
          for (const [method, url, body] of cases) {
            const response = await request(url, token, method, body);
            assert.equal(response.status, denied, `${actor}: ${method} ${url} ${JSON.stringify(response.body)}`);
          }
        }
        for (const token of [reporterToken, adminTokenA]) {
          assert.equal((await request(livePath, token, "PATCH", { publicationStatus: "DRAFT" })).status, 403);
        }
        for (const token of [adminTokenA, publisherOnly]) {
          assert.equal((await request(livePath, token, "DELETE")).status, 403);
        }
        const keyword = `PrivateCorrection${suffix}`;
        const corrections = await Promise.all([
          request(livePath, reporterToken, "PATCH", {
            title: keyword, metaDescription: keyword, content: `<p>${keyword}</p>`,
            categoryId: null, thumbnailUrl: "https://example.test/private.png", expectedRevisionVersion: 1,
          }),
          request(livePath, reporterToken, "PUT", {
            title: keyword, metaDescription: keyword, content: `<p>${keyword}</p>`,
            categoryId: null, thumbnailUrl: "https://example.test/private.png", expectedRevisionVersion: 1,
          }),
        ]);
        assert.deepEqual(corrections.map(row => row.status).sort(), [200, 409]);
        assert.equal((await request(livePath, editor)).body.data.title, keyword);
        // The full disposable suite creates many unrelated stories, so the\n        // default first page is not an identity lookup. Exercise the staff\n        // search/list contract for this exact unique working revision.\n        const staffMatches = await request(`${path}?q=${encodeURIComponent(keyword)}&page=1&pageSize=20`, editor);\n        assert.equal(staffMatches.status, 200);\n        assert.equal(staffMatches.body.meta.total, 1);\n        assert.equal(staffMatches.body.data.length, 1);\n        assert.equal(staffMatches.body.data[0].id, String(live.id));\n        assert.equal(staffMatches.body.data[0].title, keyword);
        assert.deepEqual(await readPublic(), publicBefore);
        assert.equal((await request(`${publicPath}?q=${keyword}`)).body.meta.total, 0);
        assert.equal((await request(`${publicPath}/${created.body.data.id}`)).status, 404);
        assert.equal((await request(livePath, editor, "PATCH", {
          publicationStatus: "DRAFT", expectedRevisionVersion: 1,
        })).status, 403);
        assert.equal((await request(`${livePath}?expectedRevisionVersion=1`, editorWithDelete, "DELETE")).status, 409);
        const stillLive = await prisma.news.findUniqueOrThrow({ where: { id: live.id } });
        assert.equal(stillLive.liveRevisionVersion, 1);
        assert.deepEqual(stillLive.publishedAt, live.publishedAt);
        assert.equal(await prisma.news.count({ where: { categoryId: category.id } }), 2);
        assert.equal((await prisma.news.findUniqueOrThrow({
          where: { id: BigInt(created.body.data.id) },
        })).publicationStatus, "DRAFT");

        assert.equal((await request(livePath, editor, "PATCH", {
          publicationStatus: "DRAFT", expectedRevisionVersion: 2, author: null,
        })).status, 403);
        assert.equal((await request(livePath, editor, "PATCH", { publicationStatus: "DRAFT", expectedRevisionVersion: 2 })).status, 403);
        const target = { newsId: String(live.id), expectedRevisionVersion: 2, expectedLiveRevisionVersion: 1 };
        // Even a publishing editor's bearer token cannot record a human withdrawal.
        assert.equal((await request(livePath+"/withdraw", editor, "POST", target)).status, 403);
        assert.equal((await request(livePath+"/withdraw", reporterToken, "POST", target)).status, 403);
        assert.equal((await request(livePath, reporterToken, "PATCH", {
          title: "Stale correction", expectedRevisionVersion: 1,
        })).status, 409);
        assert.deepEqual(await readPublic(), publicBefore);
        const deletable = await prisma.news.create({ data: {
          ...payload, categoryId: category.id, publicationStatus: "PUBLISHED", publishedAt: new Date(),
        } });
        await prisma.newsRevision.create({ data: {
          ...payload, categoryId: category.id, newsId: deletable.id, version: 1, status: "APPROVED",
        } });
        await prisma.news.update({ where: { id: deletable.id }, data: { liveRevisionVersion: 1 } });
        assert.equal((await request(`${path}/${deletable.id}?expectedRevisionVersion=1`, editorWithDelete, "DELETE")).status, 200);
        assert.equal((await request(`${publicPath}/${deletable.id}`)).status, 404);
        assert.ok((await prisma.news.findUniqueOrThrow({ where: { id: deletable.id } })).deletedAt);
      });

      await t.test(
        "only superadmin can hard delete a user and all account profiles",
        async () => {
          const { user: target } = await fixtureUser([defaultRole]);
          await prisma.userProfile.update({
            where: { userId: target.id },
            data: {
              hasHcpProfile: true,
              professionalTitle: "Doctor",
              specialists: ["General Practice"],
              licenseNumber: `TEST-${target.id}`,
              institution: "Test Institution",
              country: "Nigeria",
              consentedToVerify: true,
              acceptedPrivacyNotice: true,
              verificationStatus: "pending",
              submittedAt: new Date(),
              nmdCreatedAt: new Date(),
              nmdUpdatedAt: new Date(),
            },
          });

          assert.equal(
            (
              await request(
                `/api/v1/admin/staff/${target.id}/hard-delete`,
                adminTokenA,
                "DELETE",
              )
            ).status,
            403,
          );

          const deleted = await request(
            `/api/v1/admin/staff/${target.id}/hard-delete`,
            superAdminActorToken,
            "DELETE",
          );
          assert.equal(deleted.status, 200);
          assert.deepEqual(deleted.body.data, {
            id: target.id,
            deleted: true,
          });
          assert.equal(
            await prisma.user.count({ where: { id: target.id } }),
            0,
          );
          assert.equal(
            await prisma.userProfile.count({ where: { userId: target.id } }),
            0,
          );
          assert.equal(
            await prisma.userRole.count({ where: { userId: target.id } }),
            0,
          );
        },
      );

      await t.test(
        "database catalogue equals shared keys and rejects invalid assignments",
        async () => {
          const rows = await prisma.$queryRaw<{ code: string }[]>`
          SELECT code FROM permissions ORDER BY code
        `;
          assert.deepEqual(
            rows.map((row) => row.code).filter(code => !isRetiredNmdPermission(code)),
            permissionCodes.filter(code => !isRetiredNmdPermission(code)).sort(),
          );
          assert.ok(
            rows.every(row => permissionCodes.includes(row.code as any)),
            "stored historical grants are known; fresh seed need not recreate retired codes"
          );
          assert.equal(superAdminRole.isSystem, true);
          assert.equal(superAdminRole.isActive, true);
          assert.deepEqual(
            superAdminRole.rolePermissions
              .map((grant) => grant.permissionCode).filter(code => !isRetiredNmdPermission(code))
              .sort(),
            permissionCodes.filter((code) => code !== "news.publish" && !isRetiredNmdPermission(code)).sort(),
          );
          assert.equal(
            permissionAssignmentSchema.safeParse(["products.update"]).success,
            false,
          );
          assert.equal(
            permissionAssignmentSchema.safeParse(["nmd_requests.create"])
              .success,
            false,
          );
          assert.equal(
            permissionAssignmentSchema.safeParse(["products.all"]).success,
            false,
          );
          const loadedRole = await prisma.role.findUniqueOrThrow({
            where: { id: editorRole.id },
            include: roleWithPermissions,
          });
          assert.deepEqual(
            loadedRole.rolePermissions
              .map((grant) => grant.permissionCode)
              .sort(),
            ["products.update", "products.view"],
          );
          await assert.rejects(
            () =>
              prisma.$executeRaw`
            INSERT INTO role_permissions (role_id, permission_code)
            VALUES (${editorRole.id}::uuid, ${"products.view"})
          `,
          );
          await assert.rejects(
            () =>
              prisma.$executeRaw`
            INSERT INTO role_permissions (role_id, permission_code)
            VALUES (${randomUUID()}::uuid, ${"products.view"})
          `,
          );
          await assert.rejects(
            () =>
              prisma.$executeRaw`
            INSERT INTO role_permissions (role_id, permission_code)
            VALUES (${editorRole.id}::uuid, ${"unknown.view"})
          `,
          );
        },
      );

      await t.test(
        "missing identities and historical professional accounts fail closed",
        async () => {
          assert.equal((await request("/api/v1/users")).status, 401);
          assert.equal(
            (await request("/api/v1/roles", "invalid-token")).status,
            401,
          );
          assert.equal(
            (await request("/api/v1/users", viewerToken)).status,
            403,
          );
          const publicUser = await prisma.user.create({
            data: {
              email: `${randomUUID()}@example.invalid`,
              name: "Registration Fixture",
              authProvider: "credentials",
              roles: { create: { roleId: defaultRole.id } },
            },
          });
          const context = await resolveAuthContextForUserId(publicUser.id);
          assert.deepEqual(context?.roleNames, []);
          assert.deepEqual(context?.permissions, []);
          assert.deepEqual(context?.pendingVerificationPermissions, []);
          assert.equal(context?.user.profile, null);
          assert.equal(context?.permissions.includes("products.view"), false);
        },
      );

      await t.test("professional retirement preserves rows, staff access and rejects every legacy route", async () => {
        const { user: normal, token: staffToken } = await fixtureUser([viewerRole]);
        const { user: mixed, token: mixedToken } = await fixtureUser([viewerRole, defaultRole], "active", {nmdVerified:true});
        const { user: disabled, token: disabledToken } = await fixtureUser([viewerRole, defaultRole], "inactive", {nmdVerified:true});
        const { user: waiting, token: waitingToken } = await fixtureUser([viewerRole, defaultRole], "waiting");
        const { user: noGrant, token: emptyToken } = await fixtureUser([]);
        const professional = await prisma.user.create({data: {
          email: `${randomUUID()}@example.invalid`, name: "Legacy professional only", authProvider:"credentials",
          emailVerifiedAt: new Date(), roles:{ create:{roleId:defaultRole.id} },
          profile:{ create:{hasStaffProfile:false, hasHcpProfile:true, verificationStatus:"verified", professionalTitle:"Synthetic title", licenseNumber:"TEST-ONLY", verifiedAt:new Date()} }
        }});
        const { signSession } = await import("../src/modules/v1/auth/session");
        const professionalToken=signSession(professional);
        const ids=[normal.id,mixed.id,disabled.id,waiting.id,noGrant.id,professional.id];
        async function snapshot() {
          return prisma.user.findMany({where:{id:{in:ids}},orderBy:{id:"asc"},include:{
            profile:true,roles:{orderBy:{roleId:"asc"},include:{role:{include:{rolePermissions:{orderBy:{permissionCode:"asc"}}}}}}
          }});
        }
        const before=await snapshot();
        for (const [token,expected,expectedRoles] of [
          [staffToken,["products.view"],[viewerRole.name]],
          [mixedToken,["products.view"],[viewerRole.name]],
          [disabledToken,[],[]],[waitingToken,[],[]],[emptyToken,[],[]],[professionalToken,[],[]],
        ] as const) {
          const me=await request("/api/v1/auth/me",token);
          assert.equal(me.status,200);
          assert.deepEqual(me.body.data.permissions,expected);
          assert.deepEqual(me.body.data.roles,expectedRoles);
          assert.equal(me.body.data.nmdVerificationStatus,null);
          assert.equal((await request("/api/v1/admin/products",token)).status,expected.length?200:403);
          for (const [path,method] of [
            ["/api/v1/nmd/profile","GET"],["/api/v1/nmd/profile","PUT"],["/api/v1/nmd/profile","PATCH"],
            ["/api/v1/admin/nmd-requests","GET"],["/api/v1/admin/nmd-requests/counter","GET"],
            ["/api/v1/admin/nmd-requests/1","GET"],["/api/v1/admin/nmd-requests/1/decision","PATCH"],
          ]) {
            const direct=await fetch(base+path,{method,headers:{Authorization:`Bearer ${token}`}});
            assert.equal(direct.status,404,path);
          }
        }
        for(const path of ["/api/v1/nmd/profile","/api/v1/admin/nmd-requests/counter"]) {
          assert.equal((await fetch(base+path)).status,404);
          assert.equal((await fetch(base+path,{headers:{Authorization:`Bearer ${superAdminActorToken}`}})).status,404);
        }
        assert.deepEqual(await snapshot(),before,"all identity, staff/profile, invitation, professional history and role rows are unchanged");
        const catalogue=await request("/api/v1/permissions",superAdminActorToken);
        assert.equal(catalogue.status,200);
        assert.ok(catalogue.body.data.flatMap((row:any)=>row.codes).every((code:string)=>!isRetiredNmdPermission(code)));
        const options=await request("/api/v1/admin/staff/roles/options?includeInactive=true",superAdminActorToken);
        assert.equal(options.status,200);
        assert.ok(!options.body.data.some((row:any)=>row.name==="nmd_access"));
        assert.equal((await request("/api/v1/roles?q=nmd_access",superAdminActorToken)).body.data.length,0);
        assert.equal((await request("/api/v1/roles",superAdminActorToken,"POST",{name:`legacy_grant_${suffix}`,label:"Rejected retired grant",permissions:["nmd_profile.view"]})).status,400);
        assert.equal((await request("/api/v1/users",superAdminActorToken,"POST",{name:"No implicit role",email:`${randomUUID()}@example.invalid`})).status,400);
        assert.equal((await request(`/api/v1/users/${mixed.id}/roles`,superAdminActorToken,"PUT",{roles:["nmd_access"]})).status,400);
        assert.equal((await request(`/api/v1/users/${mixed.id}/roles`,superAdminActorToken,"PUT",{roles:[viewerRole.name]})).status,200);
        assert.equal(await prisma.userRole.count({where:{userId:mixed.id,roleId:defaultRole.id}}),1,"ordinary staff edit preserves historical role");
        assert.equal((await request("/api/v1/admin/products",mixedToken)).status,200);
      });

      await t.test("viewer, editor, multiple and inactive roles", async () => {
        assert.equal(
          (await request("/api/v1/admin/products", viewerToken)).status,
          200,
        );
        assert.equal(
          (await request("/api/v1/admin/products/1", viewerToken, "PUT", {}))
            .status,
          403,
        );
        assert.equal(
          (await request("/api/v1/admin/products", editorToken, "POST", {}))
            .status,
          403,
        );
        assert.equal(
          (await request("/api/v1/admin/products/1", editorToken, "DELETE"))
            .status,
          403,
        );
        assert.notEqual(
          (await request("/api/v1/admin/products/1", editorToken, "PUT", {}))
            .status,
          403,
        );
        assert.equal(
          (await request("/api/v1/admin/products", multiToken)).status,
          200,
        );
        assert.equal(
          (await request("/api/v1/admin/product-categories", multiToken))
            .status,
          200,
        );
        assert.equal(
          (await request("/api/v1/admin/products", inactiveToken)).status,
          403,
        );
        assert.equal(
          (await request("/api/v1/admin/products", waitingStaffToken)).status,
          403,
        );
        assert.equal(
          (await request("/api/v1/admin/products", disabledStaffToken)).status,
          403,
        );
        assert.equal(
          (await request("/api/v1/admin/products", noGrantToken)).status,
          403,
        );
      });

      await t.test(
        "removed or disabled staff retain no effective grants with an existing token",
        async () => {
          const { user: removed, token: removedToken } = await fixtureUser([
            superAdminRole,
            defaultRole,
          ]);
          assert.equal(
            (await request("/api/v1/admin/products", removedToken)).status,
            200,
          );
          await prisma.userProfile.update({
            where: { userId: removed.id },
            data: {
              isEnabled: false,
              onboardingState: "inactive",
              disabledAt: new Date(),
              removedAt: new Date(),
            },
          });
          for (const path of [
            "/api/v1/admin/products",
            "/api/v1/admin/staff",
            "/api/v1/roles",
          ]) {
            assert.equal((await request(path, removedToken)).status, 403, path);
          }
          const context = await resolveAuthContextForUserId(removed.id);
          assert.ok(context);
          assert.equal(context.staffEligible, false);
          assert.ok(!context.roleNames.includes("superadmin"));
          assert.deepEqual(context.permissions, []);
          assert.deepEqual(context.roleNames, []);
          assert.equal(
            (await request("/api/v1/auth/me", removedToken)).status,
            200,
          );
        },
      );

      await t.test(
        "same-token revocation and browser-supplied grants cannot authorize",
        async () => {
          assert.equal(
            (await request("/api/v1/admin/products", viewerToken)).status,
            200,
          );
          await prisma.rolePermission.delete({
            where: {
              roleId_permissionCode: {
                roleId: viewerRole.id,
                permissionCode: "products.view",
              },
            },
          });
          assert.equal(
            (await request("/api/v1/admin/products", viewerToken)).status,
            403,
          );
          assert.equal(
            (
              await request("/api/v1/admin/products", viewerToken, "POST", {
                permissions: ["products.create"],
              })
            ).status,
            403,
          );
          assert.equal(
            (await request("/api/v1/admin/products", multiToken)).status,
            403,
          );
          assert.equal(
            (await request("/api/v1/admin/product-categories", multiToken))
              .status,
            200,
          );
          await prisma.role.update({
            where: { id: categoryRole.id },
            data: { isActive: false },
          });
          assert.equal(
            (await request("/api/v1/admin/product-categories", multiToken))
              .status,
            403,
          );
        },
      );

      await t.test(
        "admin CRUD, protected roles, assigned roles and delegation",
        async () => {
          assert.equal(
            (await request("/api/v1/users", adminTokenA)).status,
            200,
          );
          assert.equal(
            (await request("/api/v1/roles", adminTokenA)).status,
            200,
          );
          assert.equal(
            (await request("/api/v1/permissions", adminTokenA)).status,
            200,
          );
          const created = await request("/api/v1/roles", adminTokenA, "POST", {
            name: `managed_${suffix}`,
            label: "Managed Fixture",
            permissions: ["products.view"],
          });
          assert.equal(created.status, 201);
          const roleId = created.body.data.id;
          assert.equal(
            (
              await request(`/api/v1/roles/${roleId}`, adminTokenA, "PATCH", {
                label: "Updated Fixture",
                permissions: ["products.view", "products.update"],
              })
            ).status,
            200,
          );
          assert.equal(
            (await request(`/api/v1/roles/${roleId}`, adminTokenA)).body.data
              .permissions.length,
            2,
          );
          assert.equal(
            (
              await request(`/api/v1/roles/${roleId}`, adminTokenA, "PATCH", {
                label: "Should Roll Back",
                permissions: ["products.not_real"],
              })
            ).status,
            400,
          );
          assert.equal(
            (await request(`/api/v1/roles/${roleId}`, adminTokenA)).body.data
              .label,
            "Updated Fixture",
          );
          assert.equal(
            (
              await request(
                `/api/v1/roles/${adminRole.id}`,
                adminTokenA,
                "PATCH",
                { isActive: false },
              )
            ).status,
            409,
          );
          assert.equal(
            (
              await request(
                `/api/v1/roles/${defaultRole.id}`,
                adminTokenA,
                "DELETE",
              )
            ).status,
            409,
          );
          assert.equal(
            (
              await request(
                `/api/v1/roles/${viewerRole.id}`,
                adminTokenA,
                "DELETE",
              )
            ).status,
            409,
          );
          assert.equal(
            (await request(`/api/v1/roles/${roleId}`, adminTokenA, "DELETE"))
              .status,
            200,
          );
          assert.equal(
            (
              await request(
                `/api/v1/users/${adminA.id}/roles`,
                viewerToken,
                "PUT",
                { roles: [] },
              )
            ).status,
            403,
          );
        },
      );

      await t.test(
        "delegated role manager cannot grant beyond own set or replace stronger roles",
        async () => {
          const managerRole = await fixtureRole(`manager_${suffix}`, [
            "roles.view",
            "roles.create",
            "roles.update",
            "roles.delete",
            "cms_staff.view",
            "cms_staff.update",
            "products.view",
          ]);
          const { token: managerToken } = await fixtureUser([managerRole]);
          const weakRole = await request(
            "/api/v1/roles",
            managerToken,
            "POST",
            {
              name: `weak_${suffix}`,
              label: "Weak Fixture",
              permissions: ["products.view"],
            },
          );
          assert.equal(weakRole.status, 201);
          assert.equal(
            (
              await request("/api/v1/roles", managerToken, "POST", {
                name: `overreach_${suffix}`,
                label: "Overreach",
                permissions: ["products.view", "products.update"],
              })
            ).status,
            403,
          );
          assert.equal(
            (
              await request(
                `/api/v1/roles/${editorRole.id}`,
                managerToken,
                "PATCH",
                {
                  label: "Overreach",
                },
              )
            ).status,
            403,
          );
          const { user: editorUser } = await fixtureUser([editorRole]);
          assert.equal(
            (
              await request(
                `/api/v1/users/${editorUser.id}/roles`,
                managerToken,
                "PUT",
                {
                  roles: [weakRole.body.data.name],
                },
              )
            ).status,
            403,
          );
          assert.equal(
            (
              await request(
                `/api/v1/users/${adminA.id}/roles`,
                managerToken,
                "PUT",
                {
                  roles: [weakRole.body.data.name],
                },
              )
            ).status,
            403,
          );
          assert.equal(
            (
              await request(
                `/api/v1/roles/${weakRole.body.data.id}`,
                managerToken,
                "DELETE",
              )
            ).status,
            200,
          );
        },
      );

      await t.test(
        "superadmin is protected and only a holder can assign it",
        async () => {
          const { user: superAdminUser, token: superAdminToken } =
            await fixtureUser([superAdminRole]);
          await prisma.$executeRaw`
          DELETE FROM user_roles
          WHERE role_id = ${superAdminRole.id}::uuid
            AND user_id NOT IN (${superAdminUser.id}::uuid, ${superAdminActor.id}::uuid)
        `;
          const { user: recipient } = await fixtureUser([defaultRole]);
          assert.equal(
            (await request("/api/v1/users", superAdminToken)).status,
            200,
          );
          const listed = await request(
            "/api/v1/roles?q=superadmin",
            superAdminToken,
          );
          assert.equal(listed.status, 200);
          assert.equal(listed.body.data[0].name, "superadmin");
          assert.equal(
            listed.body.data[0].permissions.length,
            permissionCodes.filter((code) => code !== "news.publish" && !isRetiredNmdPermission(code)).length,
          );
          assert.equal(
            (
              await request(
                `/api/v1/users/${recipient.id}/roles`,
                adminTokenA,
                "PUT",
                {
                  roles: [neutralRole.name, "superadmin"],
                },
              )
            ).status,
            403,
          );
          assert.equal(
            (
              await request("/api/v1/users", adminTokenA, "POST", {
                name: "Unapproved Superadmin",
                email: `${randomUUID()}@example.invalid`,
                roles: ["superadmin"],
              })
            ).status,
            403,
          );
          assert.equal(
            (
              await request("/api/v1/roles", superAdminToken, "POST", {
                name: "superadmin",
                label: "Replacement",
              })
            ).status,
            409,
          );
          assert.equal(
            (
              await request(
                `/api/v1/roles/${superAdminRole.id}`,
                superAdminToken,
                "PATCH",
                {
                  isActive: false,
                },
              )
            ).status,
            409,
          );
          assert.equal(
            (
              await request(
                `/api/v1/roles/${superAdminRole.id}`,
                superAdminToken,
                "DELETE",
              )
            ).status,
            409,
          );
          assert.equal(
            (
              await request(
                `/api/v1/users/${recipient.id}/roles`,
                superAdminToken,
                "PUT",
                {
                  roles: [neutralRole.name, "superadmin"],
                },
              )
            ).status,
            200,
          );
          assert.equal(
            (
              await request(
                `/api/v1/users/${recipient.id}/roles`,
                superAdminToken,
                "PUT",
                {
                  roles: [neutralRole.name],
                },
              )
            ).status,
            200,
          );
          const created = await request(
            "/api/v1/users",
            superAdminToken,
            "POST",
            {
              name: "Approved Superadmin",
              email: `${randomUUID()}@example.invalid`,
              roles: ["superadmin"],
            },
          );
          assert.equal(created.status, 201);
          assert.equal(
            (
              await request(
                `/api/v1/users/${created.body.data.id}/roles`,
                superAdminToken,
                "PUT",
                {
                  roles: [neutralRole.name],
                },
              )
            ).status,
            200,
          );
          assert.equal(
            (
              await request(
                `/api/v1/users/${superAdminUser.id}/roles`,
                superAdminToken,
                "PUT",
                {
                  roles: [neutralRole.name],
                },
              )
            ).status,
            409,
          );
        },
      );

      await t.test(
        "concurrent last-admin removals preserve one eligible assignment",
        async () => {
          await prisma.$executeRaw`
          DELETE FROM user_roles
          WHERE role_id = ${adminRole.id}::uuid
            AND user_id NOT IN (${adminA.id}::uuid, ${adminB.id}::uuid)
        `;
          assert.equal(
            (
              await request(
                `/api/v1/users/${adminA.id}/roles`,
                adminTokenA,
                "PUT",
                {
                  roles: [neutralRole.name],
                },
              )
            ).status,
            409,
          );
          await prisma.$executeRaw`
          DELETE FROM user_roles
          WHERE role_id = ${adminRole.id}::uuid
            AND user_id NOT IN (${adminA.id}::uuid, ${adminB.id}::uuid)
        `;
          const outcomes = await Promise.all([
            request(
              `/api/v1/users/${adminA.id}/roles`,
              superAdminActorToken,
              "PUT",
              { roles: [neutralRole.name] },
            ),
            request(
              `/api/v1/users/${adminB.id}/roles`,
              superAdminActorToken,
              "PUT",
              { roles: [neutralRole.name] },
            ),
          ]);
          assert.deepEqual(
            outcomes.map((item) => item.status).sort(),
            [200, 409],
          );
          const [{ count }] = await prisma.$queryRaw<{ count: number }[]>`
          SELECT COUNT(*)::int AS count
         FROM user_roles ur
         JOIN roles r ON r.id = ur.role_id
         JOIN user_profiles sp ON sp.user_id = ur.user_id
         WHERE r.name = 'admin'
           AND sp.is_enabled = TRUE
           AND sp.has_staff_profile = TRUE
           AND sp.onboarding_state = 'active'
           AND sp.removed_at IS NULL
        `;
          assert.equal(count, 1);
        },
      );
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await prisma.$disconnect();
    }
  },
);
