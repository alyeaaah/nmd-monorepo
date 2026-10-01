/**
 * Preview/Production deployment smoke test.
 *
 * Exercises a deployed backend URL to verify the Vercel function serves the
 * Express routes correctly after a cold start. Run with:
 *
 *   BASE_URL=https://<vercel-preview>.vercel.app \
 *   SMOKE_ADMIN_TOKEN=<jwt> \
 *   pnpm --filter backend-api smoke
 *
 * Checks (in order):
 *   1. /health returns 200 without DB/migration side effects.
 *   2. Unauthenticated protected routes fail closed (401).
 *   3. One authenticated database read (product categories list).
 *   4. One authenticated database transaction (create + delete a category).
 *   5. Cloudinary signed-upload metadata endpoint (skipped if not deployed).
 *
 * Exits non-zero on the first failed assertion so CI/preview checks can gate
 * the deployment.
 */
import assert from "node:assert/strict";

const BASE_URL = (process.env.BASE_URL ?? "").replace(/\/$/, "");
const ADMIN_TOKEN = process.env.SMOKE_ADMIN_TOKEN ?? "";

if (!BASE_URL) {
  console.error("Missing BASE_URL (set it to the deployed Vercel URL).");
  process.exit(2);
}

async function request(
  path: string,
  opts: { method?: string; token?: string; body?: unknown } = {},
): Promise<{ status: number; body: any }> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method: opts.method ?? "GET",
    headers: {
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

async function main() {
  // 1. Health check — no DB, no migration, no mutation.
  const health = await request("/health");
  assert.equal(health.status, 200, `health returned ${health.status}`);
  assert.equal(health.body?.status, "ok");
  console.log("✓ /health OK");

  // 2. Auth failure — protected route without a token must fail closed.
  const unauth = await request("/api/v1/admin/product-categories");
  assert.equal(
    unauth.status,
    401,
    `expected 401 for unauthenticated read, got ${unauth.status}`,
  );
  console.log("✓ unauthenticated read fails closed (401)");

  if (!ADMIN_TOKEN) {
    console.warn(
      "ℹ SMOKE_ADMIN_TOKEN not set; skipping authenticated DB checks.",
    );
    process.exit(0);
  }

  // 3. One authenticated database read.
  const categories = await request("/api/v1/admin/product-categories", {
    token: ADMIN_TOKEN,
  });
  assert.equal(
    categories.status,
    200,
    `category list returned ${categories.status}: ${JSON.stringify(categories.body)}`,
  );
  assert.ok(Array.isArray(categories.body?.data));
  console.log("✓ authenticated DB read OK");

  // 4. One authenticated database transaction (create + delete category).
  const name = `smoke_${Date.now()}`;
  const created = await request("/api/v1/admin/product-categories", {
    method: "POST",
    token: ADMIN_TOKEN,
    body: { name, description: "smoke test fixture" },
  });
  assert.equal(
    created.status,
    201,
    `category create returned ${created.status}: ${JSON.stringify(created.body)}`,
  );
  const categoryId = created.body?.data?.id;
  assert.ok(categoryId, "created category missing id");
  console.log("✓ authenticated DB transaction (create) OK");

  const deleted = await request(
    `/api/v1/admin/product-categories/${categoryId}`,
    { method: "DELETE", token: ADMIN_TOKEN },
  );
  assert.equal(
    deleted.status,
    200,
    `category delete returned ${deleted.status}: ${JSON.stringify(deleted.body)}`,
  );
  console.log("✓ authenticated DB transaction (delete) OK");

  // 5. Cloudinary signed-upload metadata (available once issue #51 lands).
  const signature = await request("/api/v1/admin/media/signature", {
    method: "POST",
    token: ADMIN_TOKEN,
    body: { filename: "smoke.png", mimeType: "image/png" },
  });
  if (signature.status === 404) {
    console.warn(
      "ℹ /signature not deployed (issue #51 not merged yet); skipping.",
    );
  } else {
    assert.equal(
      signature.status,
      201,
      `signature returned ${signature.status}: ${JSON.stringify(signature.body)}`,
    );
    assert.ok(signature.body?.data?.signature, "signature payload missing signature");
    console.log("✓ Cloudinary signed-upload metadata OK");
  }

  console.log("\nAll smoke checks passed.");
}

main().catch((err) => {
  console.error("Smoke test failed:", err);
  process.exit(1);
});
