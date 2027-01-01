import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { prisma } from "../src/config/prisma";

/** Existing ON-contract tests share the same disposable singleton. Run serial
 * and restore the exact prior state; production seed remains OFF. */
export async function enableCatalogForTest(t: TestContext) {
  assert.equal(process.env.RBAC_TEST_DATABASE, "1");
  assert.ok(["127.0.0.1", "localhost"].includes(new URL(process.env.DATABASE_URL ?? "").hostname));
  const prior = await prisma.catalogSettings.findUniqueOrThrow({ where: { id: 1 } });
  await prisma.catalogSettings.update({ where: { id: 1 }, data: { showProducts: true } });
  t.after(async () => {
    await prisma.catalogSettings.update({ where: { id: 1 }, data: { showProducts: prior.showProducts } });
    await prisma.$disconnect();
  });
}
