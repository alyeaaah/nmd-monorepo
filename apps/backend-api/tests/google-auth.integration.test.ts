import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mock, test } from "node:test";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";

import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { AuthError, authService } from "../src/modules/v1/auth/auth.service";

env.GOOGLE_CLIENT_ID ??= "test-google-client-id";

type FakePayload = {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
};

function mockGooglePayload(payload: FakePayload) {
  mock.method(OAuth2Client.prototype, "verifyIdToken", async () => ({
    getPayload: () => payload,
  }));
}

async function expectAuthError(promise: Promise<unknown>, status: number) {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof AuthError);
    assert.equal(error.statusCode, status);
    return true;
  });
}

test(
  "Google sign-in account linking on disposable PostgreSQL",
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
    t.after(async () => {
      mock.restoreAll();
      await prisma.$disconnect();
    });

    await t.test("new public identities never acquire CMS or retired professional roles", async () => {
      const email=`${randomUUID()}@example.invalid`;
      mockGooglePayload({sub:randomUUID(),email,email_verified:true});
      const created=await authService.googleAuth({idToken:"fixture"});
      assert.deepEqual(created.user.roles,[]);
      assert.deepEqual(created.user.permissions,[]);
      assert.equal(await prisma.userRole.count({where:{userId:created.user.id}}),0);
      const passwordEmail=`${randomUUID()}@example.invalid`;
      await authService.register({email:passwordEmail,name:"Public fixture",password:"SyntheticPassword123"}).catch(()=>undefined);
      const publicUser=await prisma.user.findUniqueOrThrow({where:{email:passwordEmail}});
      assert.equal(await prisma.userRole.count({where:{userId:publicUser.id}}),0);
      await prisma.user.update({where:{id:publicUser.id},data:{emailVerifiedAt:new Date()}});
      const login=await authService.login({email:passwordEmail,password:"SyntheticPassword123"});
      assert.deepEqual(login.user.permissions,[]);
      assert.deepEqual(login.user.roles,[]);
    });

    await t.test("rejects a Google identity whose email is unverified", async () => {
      mockGooglePayload({
        sub: randomUUID(),
        email: `${randomUUID()}@example.invalid`,
        email_verified: false,
      });
      await expectAuthError(authService.googleAuth({ idToken: "x" }), 401);
    });

    await t.test(
      "discards a password set on an unverified account before linking",
      async () => {
        const email = `${randomUUID()}@example.invalid`;
        const attackerPassword = "attacker123";
        await authService.register({
          email,
          name: "Pre-registered",
          password: attackerPassword,
        }).catch(() => undefined); // email delivery is not configured in tests

        const preRegistered = await prisma.user.findUniqueOrThrow({
          where: { email },
        });
        assert.ok(preRegistered.passwordHash);
        assert.equal(preRegistered.emailVerifiedAt, null);

        mockGooglePayload({ sub: randomUUID(), email, email_verified: true });
        const response = await authService.googleAuth({ idToken: "x" });
        assert.ok(response.token);

        const linked = await prisma.user.findUniqueOrThrow({ where: { email } });
        assert.equal(linked.passwordHash, null);
        assert.equal(linked.authProvider, "google");
        assert.ok(linked.emailVerifiedAt);

        await expectAuthError(
          authService.login({ email, password: attackerPassword }),
          401,
        );
      },
    );

    await t.test("keeps the password of an already verified account", async () => {
      const email = `${randomUUID()}@example.invalid`;
      const passwordHash = await bcrypt.hash("owner1234", 4);
      await prisma.user.create({
        data: {
          email,
          name: "Verified owner",
          passwordHash,
          authProvider: "credentials",
          emailVerifiedAt: new Date(),
        },
      });

      mockGooglePayload({ sub: randomUUID(), email, email_verified: true });
      await authService.googleAuth({ idToken: "x" });

      const linked = await prisma.user.findUniqueOrThrow({ where: { email } });
      assert.equal(linked.passwordHash, passwordHash);
      assert.equal(linked.authProvider, "credentials");
    });

    await t.test(
      "refuses to re-link an email bound to another Google account",
      async () => {
        const email = `${randomUUID()}@example.invalid`;
        await prisma.user.create({
          data: {
            email,
            name: "Linked",
            authProvider: "google",
            googleId: randomUUID(),
            emailVerifiedAt: new Date(),
          },
        });

        mockGooglePayload({ sub: randomUUID(), email, email_verified: true });
        await expectAuthError(authService.googleAuth({ idToken: "x" }), 409);
      },
    );
  },
);
