import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import {
  SESSION_COOKIE,
  SESSION_HINT_COOKIE,
} from "../src/modules/v1/auth/session";

function cookiesFrom(response: Response) {
  return response.headers.getSetCookie();
}

function sessionCookiePair(response: Response) {
  const raw = cookiesFrom(response).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  assert.ok(raw, "session cookie was not set");
  return raw.split(";")[0];
}

test(
  "HttpOnly session cookie on disposable PostgreSQL",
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
    const trustedOrigin = "http://localhost:5173";
    env.CORS_ORIGINS.splice(0, env.CORS_ORIGINS.length, trustedOrigin);

    const server = createApp().listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    t.after(async () => {
      server.close();
      await prisma.$disconnect();
    });

    const email = `${randomUUID()}@example.invalid`;
    const password = "correct1horse";
    await prisma.user.create({
      data: {
        email,
        name: "Cookie user",
        authProvider: "credentials",
        passwordHash: await bcrypt.hash(password, 4),
        emailVerifiedAt: new Date(),
      },
    });

    const login = () =>
      fetch(`${base}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: trustedOrigin },
        body: JSON.stringify({ email, password }),
      });

    let cookie = "";

    await t.test("login sets an HttpOnly cookie and returns no token", async () => {
      const response = await login();
      assert.equal(response.status, 200);
      const body = (await response.json()) as { data: Record<string, unknown> };
      assert.equal(body.data.token, undefined);
      assert.equal((body.data.user as { email: string }).email, email);

      const raw = cookiesFrom(response).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
      assert.ok(raw);
      assert.match(raw, /HttpOnly/i);
      assert.match(raw, /SameSite=Lax/i);
      const hint = cookiesFrom(response).find((c) =>
        c.startsWith(`${SESSION_HINT_COOKIE}=`),
      );
      assert.ok(hint);
      assert.doesNotMatch(hint, /HttpOnly/i);
      cookie = sessionCookiePair(response);
    });

    await t.test("the cookie authenticates /me", async () => {
      const me = await fetch(`${base}/api/v1/auth/me`, { headers: { Cookie: cookie } });
      assert.equal(me.status, 200);
    });

    await t.test("cookie-authenticated writes require a trusted Origin", async () => {
      // The Origin guard is app-wide and runs before routing, so any path works.
      const path = `${base}/api/v1/origin-check`;
      const untrusted = await fetch(path, {
        method: "POST",
        headers: {
          Cookie: cookie,
          Origin: "https://evil.example",
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      assert.equal(untrusted.status, 403);

      const missing = await fetch(path, {
        method: "POST",
        headers: { Cookie: cookie, "Content-Type": "application/json" },
        body: "{}",
      });
      assert.equal(missing.status, 403);

      const trusted = await fetch(path, {
        method: "POST",
        headers: {
          Cookie: cookie,
          Origin: trustedOrigin,
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      assert.notEqual(trusted.status, 403);
    });

    await t.test("tokens without the versioned claims are rejected", async () => {
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      const legacy = jwt.sign({}, env.JWT_SECRET, { subject: user.id });
      const me = await fetch(`${base}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${legacy}` },
      });
      assert.equal(me.status, 401);
    });

    await t.test("password reset revokes existing sessions", async () => {
      const resetToken = randomUUID() + randomUUID();
      await prisma.user.update({
        where: { email },
        data: {
          passwordResetTokenHash: createHash("sha256").update(resetToken).digest("hex"),
          passwordResetExpiresAt: new Date(Date.now() + 60_000),
        },
      });
      const reset = await fetch(`${base}/api/v1/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: trustedOrigin },
        body: JSON.stringify({ token: resetToken, password: "Another2horse!" }),
      });
      assert.equal(reset.status, 200);

      const me = await fetch(`${base}/api/v1/auth/me`, { headers: { Cookie: cookie } });
      assert.equal(me.status, 401);
    });

    await t.test("logout clears the session and hint cookies", async () => {
      const response = await fetch(`${base}/api/v1/auth/logout`, {
        method: "POST",
        headers: { Cookie: cookie, Origin: trustedOrigin },
      });
      assert.equal(response.status, 204);
      const cleared = cookiesFrom(response);
      for (const name of [SESSION_COOKIE, SESSION_HINT_COOKIE]) {
        const entry = cleared.find((c) => c.startsWith(`${name}=`));
        assert.ok(entry, `${name} not cleared`);
        assert.match(entry, /Expires=Thu, 01 Jan 1970/);
      }
    });
  },
);
