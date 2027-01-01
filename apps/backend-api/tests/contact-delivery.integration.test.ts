import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test, mock } from "node:test";
import nodemailer from "nodemailer";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { createApp } from "../src/app";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { signSession } from "../src/modules/v1/auth/session";
import {
  contactDeliveryStatusDtoSchema,
  contactDeliveryWorkerResponseSchema,
  contactDeliveryListDtoSchema,
} from "@repo/shared-schema";
import { classifyContactSmtpError } from "../src/modules/v1/contact-delivery/contact-delivery.service";

test("SMTP retry classification never auto-retries ambiguous acceptance", () => {
  assert.equal(
    classifyContactSmtpError({ code: "ETIMEDOUT", command: "CONN" }).kind,
    "RETRYABLE",
  );
  assert.equal(
    classifyContactSmtpError({ responseCode: 451, command: "DATA" }).kind,
    "RETRYABLE",
  );
  assert.equal(
    classifyContactSmtpError({ responseCode: 550, command: "RCPT TO" }).kind,
    "FAILED",
  );
  assert.equal(
    classifyContactSmtpError({ code: "EAUTH", command: "AUTH PLAIN" }).kind,
    "FAILED",
  );
  for (const error of [
    { code: "ETIMEDOUT", command: "DATA" },
    { code: "ETIMEDOUT" },
    { code: "DELIVERY_DEADLINE" },
    { responseCode: 421, command: "QUIT" },
    { code: "UNCONFIRMED_ACCEPTANCE" },
    new Error("private"),
  ])
    assert.equal(classifyContactSmtpError(error).kind, "AMBIGUOUS");
});

test(
  "contact outbox is atomic, retryable, duplicate-safe and operator recoverable on disposable PostgreSQL",
  {
    skip: process.env.RBAC_TEST_DATABASE !== "1",
  },
  async (t) => {
    const db = new URL(process.env.DATABASE_URL!);
    assert.equal(db.hostname, "127.0.0.1");
    const saved = { ...env };
    const secret = "synthetic-contact-worker-credential-not-production",
      recipient = "newsroom@example.invalid";
    Object.assign(env, {
      CONTACT_DELIVERY_ENABLED: true,
      CONTACT_NEWSROOM_EMAIL: undefined,
      CRON_SECRET: secret,
      SMTP_HOST: "smtp.example.invalid",
      SMTP_USERNAME: "synthetic",
      SMTP_PASSWORD: "synthetic",
      CAPTCHA_ENABLED: false,
      PUBLIC_SITE_URL: "https://news.example.test",
    });
    const inbox: {
      to: string;
      messageId: string;
      text: string;
      html: string;
    }[] = [];
    const sentAttempts: {
      to: string;
      messageId: string;
      text: string;
      html: string;
    }[] = [];
    let mailOutcome:
      "accept" | "temporary" | "permanent" | "ambiguous" | "delayed" = "accept";
    let release: () => void = () => {};
    let started: () => void = () => {};
    let startedPromise = new Promise<void>((r) => {
      started = r;
    });
    mock.method(nodemailer, "createTransport", () => ({
      close: () => {},
      sendMail: async (mail: {
        to: string;
        messageId: string;
        text: string;
        html: string;
      }) => {
        sentAttempts.push(mail);
        if (mailOutcome === "temporary")
          throw Object.assign(new Error("private contact data"), {
            code: "ETIMEDOUT",
            command: "CONN",
          });
        if (mailOutcome === "permanent")
          throw Object.assign(new Error("private SMTP reply"), {
            responseCode: 550,
            command: "RCPT TO",
          });
        if (mailOutcome === "ambiguous") {
          // Provider may have accepted it, followed by a lost acknowledgement.
          inbox.push(mail);
          throw Object.assign(new Error("private contact data"), {
            code: "ETIMEDOUT",
            command: "DATA",
          });
        }
        if (mailOutcome === "delayed") {
          started();
          await new Promise<void>((r) => {
            release = r;
          });
        }
        inbox.push(mail);
        return { accepted: [mail.to], rejected: [] };
      },
    }));
    const server = createApp().listen(0, "127.0.0.1");
    await new Promise<void>((r) => server.once("listening", r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
    t.after(async () => {
      release();
      server.close();
      mock.restoreAll();
      Object.assign(env, saved);
      await prisma.$disconnect();
    });
    async function request(
      path: string,
      opts: { method?: string; body?: unknown; token?: string } = {},
    ) {
      const r = await fetch(base + path, {
        method: opts.method ?? "GET",
        headers: {
          ...(opts.body ? { "Content-Type": "application/json" } : {}),
          ...(opts.token ? { Authorization: "Bearer " + opts.token } : {}),
          "X-Forwarded-For":
            "192.0.2." + String(1 + Math.floor(Math.random() * 200)),
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
      return {
        status: r.status,
        body: (await r.json().catch(() => null)) as any,
        cache: r.headers.get("cache-control"),
      };
    }
    const run = async () =>
      request("/internal/contact-delivery/run", { token: secret });
    const admin = await fixtureUser([
      await prisma.role.findUniqueOrThrow({ where: { name: "admin" } }),
    ]);
    const adminToken = signSession(admin.user, true);
    const other = await fixtureUser([
      await fixtureRole("contact_review_" + randomUUID().slice(0, 8), [
        "dashboard.view",
      ]),
    ]);
    const otherToken = signSession(other.user, true);
    const disabled = await fixtureUser(
      [await prisma.role.findUniqueOrThrow({ where: { name: "admin" } })],
      "inactive",
    );
    const disabledToken = signSession(disabled.user, true);
    const payload = () => ({
      fullName: "Synthetic <reader>",
      email: `${randomUUID()}@example.invalid`,
      topic: "correction",
      message: "Synthetic <script>not markup</script> correction.",
      articleUrl: "https://news.example.test/news/example",
      captchaToken: "synthetic",
    });
    // Earlier integration tests may have created outbox items on the same disposable DB.
    // Park them rather than performing delivery of unrelated fixtures.
    await prisma.contactDelivery.updateMany({
      where: { status: "PENDING" },
      data: { nextAttemptAt: new Date(Date.now() + 86_400_000) },
    });
    async function submit() {
      const p = payload();
      const response = await request("/public/contact", {
        method: "POST",
        body: p,
      });
      assert.equal(response.status, 201, JSON.stringify(response.body));
      const id = BigInt(response.body.data.id);
      const submission = await prisma.contactSubmission.findUniqueOrThrow({
        where: { id },
        include: { delivery: true },
      });
      assert.ok(submission.delivery);
      assert.equal(submission.delivery.status, "PENDING");
      assert.equal(
        await prisma.contactDelivery.count({ where: { submissionId: id } }),
        1,
      );
      assert.equal(submission.email, p.email);
      return { id, p, messageId: submission.delivery.messageId };
    }
    const read = async (id: bigint, token = adminToken) =>
      request(`/admin/contact-delivery/${id}`, { token });
    const reconcile = (
      id: bigint,
      status: "NEEDS_REVIEW" | "FAILED" | "BLOCKED",
      attemptCount: number,
      outcome: "CONFIRMED_ACCEPTED" | "CONFIRMED_NOT_ACCEPTED",
      token = adminToken,
    ) =>
      request(`/admin/contact-delivery/${id}/reconcile`, {
        method: "POST",
        token,
        body: {
          expectedStatus: status,
          expectedAttemptCount: attemptCount,
          outcome,
        },
      });
    const get = (id: bigint) =>
      prisma.contactDelivery.findUniqueOrThrow({
        where: { submissionId: id },
        include: {
          attempts: { orderBy: { attemptNumber: "asc" } },
          resolutions: true,
        },
      });
    const due = (id: bigint) =>
      prisma.contactDelivery.update({
        where: { submissionId: id },
        data: { nextAttemptAt: new Date(Date.now() - 1000) },
      });

    // A database constraint failure during the nested outbox insert rolls back
    // the submission too; private content must not appear in the error log.
    const bad = { ...payload(), articleUrl: null };
    const originalSite = env.PUBLIC_SITE_URL;
    const logs: string[] = [];
    const spy = mock.method(console, "error", (...args: unknown[]) => {
      logs.push(args.map(String).join(" "));
    });
    try {
      env.PUBLIC_SITE_URL =
        "https://" +
        [
          "a".repeat(61),
          "b".repeat(61),
          "c".repeat(61),
          "d".repeat(61),
          "test",
        ].join(".");
      const rollback = await request("/public/contact", {
        method: "POST",
        body: bad,
      });
      assert.equal(rollback.status, 500, JSON.stringify(rollback.body));
      assert.equal(
        await prisma.contactSubmission.count({ where: { email: bad.email } }),
        0,
      );
      assert.ok(logs.some((line) => line.includes("Contact request failed")));
      assert.ok(!logs.join("").includes(bad.email));
      assert.ok(!logs.join("").includes(bad.message));
    } finally {
      env.PUBLIC_SITE_URL = originalSite;
      spy.mock.restore();
    }

    // Missing config: still store the reader's submission; never issue SMTP or claim an attempt.
    const unconfigured = await submit();
    assert.equal((await get(unconfigured.id)).recipient, null);
    assert.equal((await request("/internal/contact-delivery/run")).status, 401);
    assert.equal(
      (await request("/internal/contact-delivery/run", { token: "incorrect" }))
        .status,
      401,
    );
    env.CRON_SECRET = undefined;
    assert.equal((await run()).status, 503);
    env.CRON_SECRET = secret;
    assert.equal((await run()).status, 503);
    assert.equal((await get(unconfigured.id)).attemptCount, 0);
    assert.equal(sentAttempts.length, 0);
    env.CONTACT_NEWSROOM_EMAIL = recipient;
    env.CONTACT_DELIVERY_ENABLED = false;
    assert.equal((await run()).status, 503);
    assert.equal(sentAttempts.length, 0);
    env.CONTACT_DELIVERY_ENABLED = true;
    const success = await run();
    assert.equal(success.status, 200);
    assert.equal(success.cache, "no-store");
    assert.equal(
      contactDeliveryWorkerResponseSchema.parse(success.body.data).outcome,
      "accepted",
    );
    let delivery = await get(unconfigured.id);
    assert.equal(delivery.status, "SENT");
    assert.equal(delivery.recipient, recipient);
    assert.equal(delivery.attemptCount, 1);
    assert.ok(delivery.acceptedAt);
    assert.equal(delivery.attempts[0].outcome, "ACCEPTED");
    assert.equal(inbox.length, 1);
    assert.equal(inbox[0].to, recipient);
    assert.equal(inbox[0].messageId, unconfigured.messageId);
    assert.match(inbox[0].html, /&lt;script&gt;not markup&lt;\/script&gt;/);
    assert.ok(!inbox[0].html.includes("<script>"));
    assert.ok(inbox[0].text.includes(unconfigured.p.email));
    assert.equal((await run()).body.data.outcome, "idle");
    assert.equal(inbox.length, 1);

    for (const token of [otherToken, disabledToken, signSession(admin.user)])
      assert.equal((await read(unconfigured.id, token)).status, 403);
    assert.equal(
      (
        await request("/admin/contact-delivery/not-an-id", {
          token: adminToken,
        })
      ).status,
      400,
    );
    const info = await read(unconfigured.id);
    assert.equal(info.status, 200);
    assert.equal(info.cache, "no-store");
    const list = await request("/admin/contact-delivery?status=SENT&page=1", {
      token: adminToken,
    });
    assert.equal(list.status, 200);
    assert.ok(
      contactDeliveryListDtoSchema
        .parse(list.body.data)
        .data.some((row) => row.submissionId === String(unconfigured.id)),
    );
    assert.equal(
      (
        await request("/admin/contact-delivery?status=SENT", {
          token: otherToken,
        })
      ).status,
      403,
    );
    assert.ok(!JSON.stringify(list.body).includes(unconfigured.p.email));
    assert.ok(!JSON.stringify(list.body).includes(recipient));
    const dto = contactDeliveryStatusDtoSchema.parse(info.body.data);
    assert.equal(dto.history[0].outcome, "ACCEPTED");
    assert.ok(!JSON.stringify(info.body).includes(unconfigured.p.email));
    assert.ok(!JSON.stringify(info.body).includes(recipient));

    // Retry a definitive pre-acceptance timeout; idempotent repeated invocations.
    const retry = await submit();
    mailOutcome = "temporary";
    const failedOnce = await run();
    assert.equal(failedOnce.body.data.outcome, "retry");
    delivery = await get(retry.id);
    assert.equal(delivery.status, "PENDING");
    assert.equal(delivery.attemptCount, 1);
    assert.ok(delivery.nextAttemptAt.getTime() - Date.now() > 45_000);
    assert.equal(delivery.attempts[0].safeCode, "SMTP_PRE_ACCEPT_TIMEOUT");
    assert.equal((await run()).body.data.outcome, "idle");
    await due(retry.id);
    mailOutcome = "accept";
    const simultaneous = await Promise.all([run(), run()]);
    assert.deepEqual(simultaneous.map((r) => r.body.data.outcome).sort(), [
      "accepted",
      "idle",
    ]);
    delivery = await get(retry.id);
    assert.equal(delivery.attemptCount, 2);
    assert.equal(delivery.status, "SENT");
    assert.equal(
      inbox.filter((m) => m.messageId === retry.messageId).length,
      1,
    );
    assert.equal(
      sentAttempts.filter((m) => m.messageId === retry.messageId).length,
      2,
    );
    assert.equal(
      await prisma.contactSubmission.count({ where: { id: retry.id } }),
      1,
    );

    // Confirmed transient errors back off and stop at three attempts.
    const exhausted = await submit();
    mailOutcome = "temporary";
    for (let i = 1; i <= 3; i++) {
      const r = await run();
      assert.equal(r.body.data.outcome, i === 3 ? "failed" : "retry");
      const d = await get(exhausted.id);
      assert.equal(d.attemptCount, i);
      if (i === 2) assert.ok(d.nextAttemptAt.getTime() - Date.now() > 270_000);
      if (i < 3) await due(exhausted.id);
    }
    assert.equal((await get(exhausted.id)).status, "FAILED");
    assert.equal((await get(exhausted.id)).safeCode, "RETRIES_EXHAUSTED");
    assert.equal((await run()).body.data.outcome, "idle");
    assert.equal(
      (
        await reconcile(
          exhausted.id,
          "FAILED",
          3,
          "CONFIRMED_NOT_ACCEPTED",
          otherToken,
        )
      ).status,
      403,
    );
    assert.equal(
      (await reconcile(exhausted.id, "FAILED", 2, "CONFIRMED_NOT_ACCEPTED"))
        .status,
      409,
    );
    assert.equal(
      (await reconcile(exhausted.id, "FAILED", 3, "CONFIRMED_NOT_ACCEPTED"))
        .status,
      200,
    );
    assert.equal((await get(exhausted.id)).attemptLimit, 6);
    assert.equal(
      (await get(exhausted.id)).resolutions[0].actorId,
      admin.user.id,
    );
    mailOutcome = "accept";
    assert.equal((await run()).body.data.outcome, "accepted");
    assert.equal((await get(exhausted.id)).attemptCount, 4);

    // Permanent rejection stops immediately, and an operator can never exceed
    // the cumulative six-attempt cap even after explicit reconciliation.
    const capped = await submit();
    mailOutcome = "permanent";
    for (let i = 1; i <= 6; i++) {
      assert.equal((await run()).body.data.outcome, "failed");
      const d = await get(capped.id);
      assert.equal(d.attemptCount, i);
      assert.equal(d.safeCode, "SMTP_PERMANENT_REJECTION");
      assert.equal((await run()).body.data.outcome, "idle");
      if (i < 6)
        assert.equal(
          (await reconcile(capped.id, "FAILED", i, "CONFIRMED_NOT_ACCEPTED"))
            .status,
          200,
        );
    }
    assert.equal(
      (await reconcile(capped.id, "FAILED", 6, "CONFIRMED_NOT_ACCEPTED"))
        .status,
      409,
    );
    assert.equal((await get(capped.id)).attemptCount, 6);
    assert.equal(
      inbox.filter((m) => m.messageId === capped.messageId).length,
      0,
    );

    // SMTP acceptance may have occurred before a DATA timeout. Never auto-retry.
    const ambiguous = await submit();
    mailOutcome = "ambiguous";
    assert.equal((await run()).body.data.outcome, "needs_review");
    assert.equal((await get(ambiguous.id)).status, "NEEDS_REVIEW");
    assert.equal((await get(ambiguous.id)).attempts[0].outcome, "AMBIGUOUS");
    assert.equal(
      inbox.filter((m) => m.messageId === ambiguous.messageId).length,
      1,
    );
    await due(ambiguous.id);
    mailOutcome = "accept";
    assert.equal((await run()).body.data.outcome, "idle");
    assert.equal(
      inbox.filter((m) => m.messageId === ambiguous.messageId).length,
      1,
    );
    assert.equal(
      (await reconcile(ambiguous.id, "NEEDS_REVIEW", 1, "CONFIRMED_ACCEPTED"))
        .status,
      200,
    );
    assert.equal((await get(ambiguous.id)).status, "SENT");
    assert.equal(
      (
        await reconcile(
          ambiguous.id,
          "NEEDS_REVIEW",
          1,
          "CONFIRMED_NOT_ACCEPTED",
        )
      ).status,
      409,
    );
    assert.equal((await run()).body.data.outcome, "idle");

    // Expired leases are ambiguous, even if an old worker returns later.
    const expired = await submit();
    mailOutcome = "delayed";
    startedPromise = new Promise<void>((r) => {
      started = r;
    });
    const running = run();
    await startedPromise;
    assert.equal(
      (await run()).body.data.outcome,
      "idle",
      "a claim still in flight cannot be sent twice",
    );
    await prisma.contactDelivery.update({
      where: { submissionId: expired.id },
      data: { leaseUntil: new Date(Date.now() - 1000) },
    });
    const reaper = await run();
    assert.equal(reaper.body.data.expired, 1);
    assert.equal((await get(expired.id)).status, "NEEDS_REVIEW");
    release();
    const stale = await running;
    assert.equal(stale.body.data.outcome, "stale");
    assert.equal((await get(expired.id)).status, "NEEDS_REVIEW");
    assert.equal(
      (await get(expired.id)).attempts[0].safeCode,
      "WORKER_LEASE_EXPIRED",
    );
    assert.equal(
      inbox.filter((m) => m.messageId === expired.messageId).length,
      1,
    );
    mailOutcome = "accept";
    assert.equal((await run()).body.data.outcome, "idle");

    // An existing recipient snapshot is never silently redirected on config change.
    const changed = await submit();
    env.CONTACT_NEWSROOM_EMAIL = "different-newsroom@example.invalid";
    const blocked = await run();
    assert.equal(blocked.body.data.blocked, 1);
    assert.equal((await get(changed.id)).status, "BLOCKED");
    assert.equal((await get(changed.id)).recipient, recipient);
    assert.equal((await get(changed.id)).attemptCount, 0);
    assert.equal(
      (await reconcile(changed.id, "BLOCKED", 0, "CONFIRMED_NOT_ACCEPTED"))
        .status,
      200,
    );
    assert.equal((await run()).body.data.outcome, "accepted");
    assert.equal(
      inbox.find((m) => m.messageId === changed.messageId)?.to,
      "different-newsroom@example.invalid",
    );
    assert.equal((await get(changed.id)).resolutions.length, 1);
    assert.ok(
      !JSON.stringify((await read(ambiguous.id)).body).includes(
        "private contact data",
      ),
    );
    // Data API role privileges are private and runtime cannot modify resolution history.
    const [privileges] = await prisma.$queryRaw<
      { rls: boolean; updateResolution: boolean; deleteResolution: boolean }[]
    >`
    SELECT (SELECT relrowsecurity FROM pg_class WHERE oid='public.contact_deliveries'::regclass) AS rls,
    has_table_privilege(current_user,'public.contact_delivery_resolutions','UPDATE') AS "updateResolution",
    has_table_privilege(current_user,'public.contact_delivery_resolutions','DELETE') AS "deleteResolution"
  `;
    assert.deepEqual(privileges, {
      rls: true,
      updateResolution: false,
      deleteResolution: false,
    });
  },
);
