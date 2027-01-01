import { enableCatalogForTest } from "./catalog-setting.fixtures";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

test(
  "auth-context cache is invalidated by the authz epoch",
  {
    skip:
      process.env.RBAC_TEST_DATABASE === "1"
        ? false
        : "Set RBAC_TEST_DATABASE=1 with a localhost database to run this suite.",
  },
  async (t) => {
    await enableCatalogForTest(t);
    const server = createApp().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    t.after(async () => {
      server.close();
      await prisma.$disconnect();
    });

    const role = await fixtureRole(`cache_${Date.now()}`, ["products.view"]);
    const { user, token } = await fixtureUser([role]);
    const me = async () => {
      const response = await fetch(`${base}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return { status: response.status, body: (await response.json()) as { data?: { name: string } } };
    };

    const first = await me();
    assert.equal(first.status, 200);

    // users.name is not authorization data: no epoch bump, so the cached
    // context (and its name) is served.
    await prisma.$executeRaw`UPDATE "users" SET "name" = 'Renamed' WHERE "id" = ${user.id}::uuid`;
    assert.equal((await me()).body.data?.name, first.body.data?.name);

    // Any authz write bumps the epoch and forces a fresh resolve.
    await prisma.$executeRaw`UPDATE "roles" SET "label" = "label" WHERE "id" = ${role.id}::uuid`;
    assert.equal((await me()).body.data?.name, "Renamed");

    // Revoking the grant is visible on the very next request.
    assert.equal(
      (await fetch(`${base}/api/v1/admin/products`, { headers: { Authorization: `Bearer ${token}` } })).status,
      200,
    );
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    assert.equal(
      (await fetch(`${base}/api/v1/admin/products`, { headers: { Authorization: `Bearer ${token}` } })).status,
      403,
    );
  },
);
