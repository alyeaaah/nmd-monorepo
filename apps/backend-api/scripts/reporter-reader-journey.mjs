// Orchestrate two fresh, disposable reporter-to-reader rehearsals.
// Only an explicitly provided local PostgreSQL admin/app role is accepted.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, mkdtemp, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const backend = join(root, "apps/backend-api");
const fixtureFont = resolve(
  process.env.JOURNEY23_FIXTURE_FONT ??
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
);
assert.ok(
  /\.ttf$/i.test(fixtureFont) && !/[()"\n\r]/.test(fixtureFont),
  "Use an existing local .ttf for synthetic rendering",
);
await access(fixtureFont);

const output = process.env.JOURNEY23_OUTPUT
  ? resolve(process.env.JOURNEY23_OUTPUT)
  : await mkdtemp(join(tmpdir(), "nmdc-journey23-evidence-"));
const args = process.argv.slice(2);
assert.ok(
  args.length === 0 || (args.length === 1 && args[0] === "--full"),
  "Use no argument or --full",
);
const full = args.includes("--full");
function localUrl(name) {
  const u = new URL(process.env[name] ?? "");
  assert.ok(
    ["postgres:", "postgresql:"].includes(u.protocol) &&
      u.hostname === "127.0.0.1" &&
      u.port &&
      u.pathname === "/postgres" &&
      u.username,
    "Explicit local scratch PostgreSQL URL required",
  );
  assert.equal(
    u.search,
    "",
    "Use a plain local scratch URL with no query overrides",
  );
  return u;
}
const adminUrl = localUrl("JOURNEY23_ADMIN_URL"),
  appUrl = localUrl("JOURNEY23_APP_URL");
assert.equal(appUrl.port, adminUrl.port);
assert.equal(appUrl.username, "app_role");
assert.notEqual(adminUrl.username, appUrl.username);
await mkdir(output, { recursive: true });
console.log("Evidence directory: " + output);
const admin = new pg.Client({ connectionString: adminUrl.toString() });
let child,
  interrupted = false;
function terminate() {
  interrupted = true;
  if (child?.pid)
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {}
}
process.once("SIGINT", terminate);
process.once("SIGTERM", terminate);
const synthetic = {
  ...Object.fromEntries(
    ["PATH", "HOME", "TMPDIR", "COREPACK_HOME", "LD_LIBRARY_PATH", "CHROME_BIN"]
      .filter((k) => process.env[k] !== undefined)
      .map((k) => [k, process.env[k]]),
  ),
  NODE_ENV: "test",
  JOURNEY23_FIXTURE_FONT: fixtureFont,
  NEXT_FONT_GOOGLE_MOCKED_RESPONSES: join(
    root,
    "apps/public-site/scripts/journey-fixture-fonts.cjs",
  ),
  RBAC_TEST_DATABASE: "1",
  JWT_SECRET: "synthetic-journey23-jwt-secret-only",
  CLOUDINARY_URL: "cloudinary://test:test@test",
  CAPTCHA_ENABLED: "false",
  CORS_ORIGINS: "http://127.0.0.1:4185",
  PUBLIC_SITE_URL: "http://127.0.0.1:5173",
  REVALIDATE_SECRET: "synthetic-journey23-cache-secret-only",
  SMTP_HOST: "",
  SMTP_USERNAME: "",
  SMTP_PASSWORD: "",
  UPSTASH_REDIS_REST_URL: "",
  UPSTASH_REDIS_REST_TOKEN: "",
  GOOGLE_CLIENT_ID: "",
  CONTACT_DELIVERY_ENABLED: "false",
  VITE_API_URL: "http://127.0.0.1:8185",
  VITE_PUBLIC_URL: "http://127.0.0.1:5173",
  VITE_DASHBOARD_URL: "http://127.0.0.1:4185",
  VITE_GOOGLE_CLIENT_ID: "fixture-client.apps.googleusercontent.test",
  VITE_CAPTCHA_ENABLED: "false",
  VITE_CAPTCHA_SITE_KEY: "fixture-site-key",
};
function dbEnv(name) {
  const d = new URL(adminUrl),
    a = new URL(appUrl);
  d.pathname = "/" + name;
  a.pathname = "/" + name;
  return { ...synthetic, DATABASE_URL: a.toString(), DIRECT_URL: d.toString() };
}
async function run(command, argv, env, label, cwd = root, timeout = 300000) {
  assert.ok(!interrupted, "rehearsal interrupted");
  const stream = createWriteStream(join(output, label + ".log"));
  child = spawn(command, argv, {
    cwd,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  const p = child;
  p.stdout.pipe(stream, { end: false });
  p.stderr.pipe(stream, { end: false });
  let timer;
  try {
    const status = await new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        try {
          process.kill(-p.pid, "SIGTERM");
        } catch {}
        reject(Error(label + " exceeded bounded timeout"));
      }, timeout);
      p.on("error", reject);
      p.on("exit", resolve);
    });
    assert.equal(
      status,
      0,
      label + " failed; inspect the redacted local test log",
    );
    console.log("PASS " + label);
  } finally {
    clearTimeout(timer);
    stream.end();
    child = undefined;
  }
}
async function withDatabase(suffix, task) {
  const name = "journey23_" + randomBytes(6).toString("hex") + "_" + suffix;
  assert.match(name, /^journey23_[a-z0-9_]+$/);
  let made = false;
  try {
    await admin.query('CREATE DATABASE "' + name + '"');
    made = true;
    const env = dbEnv(name);
    await run(
      "pnpm",
      ["--filter", "backend-api", "prisma:migrate:deploy"],
      env,
      suffix + "-migrate",
    );
    await run(
      "pnpm",
      ["--filter", "backend-api", "prisma:seed"],
      env,
      suffix + "-seed",
    );
    await run(
      "pnpm",
      ["--filter", "backend-api", "prisma:preflight"],
      env,
      suffix + "-preflight",
    );
    const owner = new pg.Client({ connectionString: env.DIRECT_URL });
    await owner.connect();
    try {
      // Normal scratch runtime-role setup, not repair or migration bypass.
      await owner.query(`GRANT USAGE ON SCHEMA public TO app_role;
        GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.users,public.roles,public.permissions,public.user_profiles,public.user_roles,public.role_permissions,public.news,public.news_categories,public.product_categories,public.products,public.product_images,public.product_warnings,public.dosage_forms,public."contact-submissions" TO app_role;
        GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO app_role;
        GRANT SELECT,UPDATE ON public.authz_state TO app_role;`);
    } finally {
      await owner.end();
    }
    await task(env);
  } finally {
    if (made) {
      await admin.query('DROP DATABASE "' + name + '" WITH (FORCE)');
      console.log("PASS " + suffix + " scratch database removed");
    }
  }
}
try {
  await admin.connect();
  const { rows } = await admin.query(
    "SELECT rolname,rolsuper,rolbypassrls FROM pg_roles WHERE rolname='app_role'",
  );
  assert.deepEqual(
    rows,
    [{ rolname: "app_role", rolsuper: false, rolbypassrls: false }],
    "fixture role must be non-superuser, non-bypass",
  );
  // No DB connection is used by generation/build. Provide explicitly local
  // dummy DB URLs rather than inheriting a deployment environment.
  const buildEnv = dbEnv("journey23_build_unused");
  await run(
    "pnpm",
    ["--filter", "@repo/shared-schema", "build"],
    buildEnv,
    "shared-build",
  );
  await run(
    "pnpm",
    ["--filter", "backend-api", "prisma:generate"],
    buildEnv,
    "prisma-generate",
  );
  if (full) {
    await run("pnpm", ["type-check", "--force"], buildEnv, "typecheck");
    await run(
      "pnpm",
      ["--filter", "internal-dashboard", "test"],
      buildEnv,
      "dashboard-tests",
    );
    await withDatabase("backend", async (env) => {
      // Equivalent to the package's pnpm test script, serial on one
      // disposable DB so authz fixtures cannot race across workers.
      const files = (await readdir(join(backend, "tests")))
        .filter((f) => f.endsWith(".test.ts"))
        .sort()
        .map((f) => "tests/" + f);
      await run(
        process.execPath,
        ["--import", "tsx", "--test", "--test-concurrency=1", ...files],
        env,
        "backend-tests",
        backend,
      );
    });
  }
  await run(
    "pnpm",
    ["--filter", "internal-dashboard", "build"],
    { ...buildEnv, NODE_ENV: "production" },
    "dashboard-build",
  );
  for (const label of ["journey-a", "journey-b"])
    await withDatabase(label.replace("-", "_"), async (env) => {
      await run(
        process.execPath,
        ["apps/internal-dashboard/scripts/reporter-reader-journey.mjs"],
        { ...env, RUNNER_TEMP: join(output, label) },
        label,
        root,
        300000,
      );
    });
  console.log("PASS two independent disposable reporter-to-reader rehearsals");
} finally {
  await admin.end();
  process.removeListener("SIGINT", terminate);
  process.removeListener("SIGTERM", terminate);
}
