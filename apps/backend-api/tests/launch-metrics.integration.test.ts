import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { mock, test } from "node:test";
import nodemailer from "nodemailer";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { signSession } from "../src/modules/v1/auth/session";
import { newsService } from "../src/modules/v1/news/news.service";
import {
  classifyPublicationHttpOutcome,
  publicationOperation,
} from "../src/modules/v1/metrics/publication-attempts";
import { readPublicationFeedbackMetrics } from "../src/modules/v1/metrics/launch-metrics";

test("publication measurement classifies statuses and explicit legacy intent", () => {
  for (const [status, expected] of [
    [201, "SUCCESS"],
    [400, "VALIDATION"],
    [404, "VALIDATION"],
    [413, "VALIDATION"],
    [401, "DENIED"],
    [403, "DENIED"],
    [429, "DENIED"],
    [409, "CONFLICT"],
    [412, "CONFLICT"],
    [500, "SERVICE"],
    [null, "SERVICE"],
  ] as const)
    assert.equal(classifyPublicationHttpOutcome(status), expected);
  assert.equal(
    publicationOperation(
      {
        method: "POST",
        originalUrl: "/api/v1/admin/news/42/approve/?ignored=private",
        body: null,
      },
      "explicit",
    ),
    "APPROVE",
  );
  assert.equal(
    publicationOperation(
      {
        method: "POST",
        originalUrl: "/API/V1/ADMIN/NEWS/42/PUBLISH",
        body: null,
      },
      "explicit",
    ),
    "LEGACY_PUBLISH",
  );
  assert.equal(
    publicationOperation(
      {
        method: "POST",
        originalUrl: "/api/v1/admin/news",
        body: { publicationStatus: "PUBLISHED" },
      },
      "legacy",
    ),
    "LEGACY_CREATE",
  );
  assert.equal(
    publicationOperation(
      {
        method: "PATCH",
        originalUrl: "/api/v1/admin/news/42",
        body: { publicationStatus: "PUBLISHED" },
      },
      "legacy",
    ),
    "LEGACY_UPDATE",
  );
  assert.equal(
    publicationOperation(
      {
        method: "PATCH",
        originalUrl: "/api/v1/admin/news/42",
        body: { title: "private" },
      },
      "legacy",
    ),
    null,
  );
  for (const route of ["submit", "return", "withdraw", "preview"])
    assert.equal(
      publicationOperation(
        {
          method: "POST",
          originalUrl: "/api/v1/admin/news/42/" + route,
          body: null,
        },
        "explicit",
      ),
      null,
    );
});

test(
  "publication and feedback report reconciles terminal HTTP outcomes and durable mail events without PII",
  {
    skip: process.env.RBAC_TEST_DATABASE !== "1",
  },
  async (t) => {
    assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
    const origin = "http://localhost:5173";
    const saved = { ...env, CORS_ORIGINS: [...env.CORS_ORIGINS] };
    const privateMarker = "synthetic-private-title-and-message-" + randomUUID();
    const email = randomUUID() + "@example.invalid";
    const secret = "local-metrics-worker-secret-not-production";
    let cacheMode = 503,
      cacheRequests = 0;
    const cache = createServer((req, res) => {
      assert.equal(req.url, "/api/revalidate");
      assert.equal(
        req.headers["x-revalidate-secret"],
        "synthetic-cache-secret-metrics-fixture-only",
      );
      cacheRequests++;
      res.writeHead(cacheMode).end();
    }).listen(0, "127.0.0.1");
    await new Promise<void>((r) => cache.once("listening", r));
    Object.assign(env, {
      CORS_ORIGINS: [origin],
      PUBLIC_SITE_URL: `http://127.0.0.1:${(cache.address() as AddressInfo).port}`,
      REVALIDATE_SECRET: "synthetic-cache-secret-metrics-fixture-only",
      CAPTCHA_ENABLED: false,
      CONTACT_DELIVERY_ENABLED: true,
      CONTACT_NEWSROOM_EMAIL: "synthetic-newsroom@example.invalid",
      CRON_SECRET: secret,
      SMTP_HOST: "smtp.example.invalid",
      SMTP_USERNAME: "synthetic",
      SMTP_PASSWORD: "synthetic",
    });
    let mode: "retry" | "accept" | "failed" | "ambiguous" = "retry";
    mock.method(nodemailer, "createTransport", () => ({
      close: () => {},
      sendMail: async (mail: { to: string }) => {
        if (mode === "retry")
          throw Object.assign(new Error(privateMarker), {
            code: "ETIMEDOUT",
            command: "CONN",
          });
        if (mode === "failed")
          throw Object.assign(new Error(privateMarker), {
            responseCode: 550,
            command: "RCPT TO",
          });
        if (mode === "ambiguous")
          throw Object.assign(new Error(privateMarker), {
            code: "ETIMEDOUT",
            command: "DATA",
          });
        return { accepted: [mail.to], rejected: [] };
      },
    }));
    const server = createApp().listen(0, "127.0.0.1");
    await new Promise<void>((r) => server.once("listening", r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
    const logs: string[] = [];
    mock.method(console, "error", (...args: unknown[]) => {
      logs.push(args.map(String).join(" "));
    });
    t.after(async () => {
      mock.restoreAll();
      Object.assign(env, saved);
      server.close();
      cache.close();
      await prisma.$disconnect();
    });
    async function http(
      path: string,
      options: {
        method?: string;
        body?: unknown;
        cookie?: string;
        token?: string;
        raw?: string;
        origin?: string;
      } = {},
    ) {
      const response = await fetch(base + path, {
        method: options.method ?? "GET",
        headers: {
          Origin: options.origin ?? origin,
          ...(options.body !== undefined || options.raw !== undefined
            ? { "Content-Type": "application/json" }
            : {}),
          ...(options.cookie ? { Cookie: options.cookie } : {}),
          ...(options.token
            ? { Authorization: "Bearer " + options.token }
            : {}),
          "X-Forwarded-For":
            "192.0.2." + String(1 + Math.floor(Math.random() * 200)),
        },
        body:
          options.raw ??
          (options.body !== undefined
            ? JSON.stringify(options.body)
            : undefined),
      });
      return {
        status: response.status,
        body: (await response.json().catch(() => null)) as any,
      };
    }
    const empty = await readPublicationFeedbackMetrics(
      new Date("2000-01-01T00:00:00Z"),
      new Date("2000-01-02T00:00:00Z"),
    );
    assert.equal(empty.publication.successRate, null);
    assert.equal(empty.publication.terminalAttempts, 0);
    assert.equal(empty.feedback.smtpAcceptanceRate, null);
    assert.equal(empty.feedback.acceptedSubmissions, 0);
    await assert.rejects(
      readPublicationFeedbackMetrics(new Date("invalid"), new Date()),
      /increasing/,
    );
    const reporter = await fixtureUser([
      await fixtureRole("metric_reporter_" + randomUUID().slice(0, 8), [
        "news.view",
        "news.create",
        "news.update",
      ]),
    ]);
    const editor = await fixtureUser([
      await prisma.role.findUniqueOrThrow({
        where: { name: "publishing_editor" },
      }),
    ]);
    const reporterCookie = "dx_session=" + signSession(reporter.user, true);
    const editorCookie = "dx_session=" + signSession(editor.user, true);
    const category = await prisma.newsCategory.create({
      data: { name: "Metrics fixture", slug: "metrics-" + randomUUID() },
    });
    const storyPayload = {
      title: privateMarker,
      author: "Synthetic Author",
      categoryId: String(category.id),
      content: "<p>" + privateMarker + "</p>",
      thumbnailUrl: "https://example.test/cover.jpg",
      thumbnailAltText: "A synthetic cover image",
    };
    await prisma.contactDelivery.updateMany({
      where: { status: "PENDING" },
      data: { nextAttemptAt: new Date(Date.now() + 86_400_000) },
    });
    await delay(30);
    const from = new Date();
    async function createSubmittedStory() {
      const create = await http("/admin/news", {
        method: "POST",
        body: storyPayload,
        cookie: reporterCookie,
      });
      assert.equal(create.status, 201, JSON.stringify(create.body));
      const id = create.body.data.id as string;
      const submit = await http(`/admin/news/${id}/submit`, {
        method: "POST",
        body: { newsId: id, version: 1 },
        cookie: reporterCookie,
      });
      assert.equal(submit.status, 200, JSON.stringify(submit.body));
      return id;
    }
    const story = await createSubmittedStory(),
      path = "/admin/news/" + story;
    const approve = (body: unknown, cookie = editorCookie) =>
      http(path + "/approve", { method: "POST", body, cookie });
    const attempts: { operation: string; status: number }[] = [];
    async function expectAttempt(
      promise: Promise<{ status: number }>,
      operation: string,
      status: number,
    ) {
      assert.equal((await promise).status, status);
      attempts.push({ operation, status });
    }
    await expectAttempt(approve({ newsId: story, version: 0 }), "APPROVE", 400);
    await expectAttempt(
      http(path + "/approve", {
        method: "POST",
        body: { newsId: story, version: 1 },
      }),
      "APPROVE",
      401,
    );
    await expectAttempt(
      approve({ newsId: story, version: 1 }, reporterCookie),
      "APPROVE",
      403,
    );
    await expectAttempt(
      http(path + "/approve", {
        method: "POST",
        body: { newsId: story, version: 1 },
        cookie: editorCookie,
        origin: "https://untrusted.example.test",
      }),
      "APPROVE",
      403,
    );
    await expectAttempt(
      http(path + "/approve", {
        method: "POST",
        raw: "{",
        cookie: editorCookie,
      }),
      "APPROVE",
      400,
    );
    await expectAttempt(approve({ newsId: story, version: 9 }), "APPROVE", 409);

    async function waitCache(
      outcome: "FAILED" | "REVALIDATED" | "NOT_CONFIGURED",
    ) {
      const deadline = Date.now() + 5_000;
      while (Date.now() < deadline) {
        if (
          await prisma.publicationAttempt.count({
            where: { startedAt: { gte: from }, cacheOutcome: outcome },
          })
        )
          return;
        await delay(25);
      }
      assert.fail("Cache metric not persisted: " + outcome);
    }
    // Real approval with a failed cache refresh remains a successful publication.
    await expectAttempt(approve({ newsId: story, version: 1 }), "APPROVE", 200);
    await waitCache("FAILED");
    await expectAttempt(approve({ newsId: story, version: 1 }), "APPROVE", 409);
    const second = await createSubmittedStory();
    const originalReview = newsService.review;
    const spy = mock.method(newsService, "review", async () => {
      throw new Error(privateMarker);
    });
    try {
      await expectAttempt(
        http("/admin/news/" + second + "/approve", {
          method: "POST",
          body: { newsId: second, version: 1 },
          cookie: editorCookie,
        }),
        "APPROVE",
        500,
      );
    } finally {
      spy.mock.restore();
    }
    assert.equal(newsService.review, originalReview);
    cacheMode = 200;
    await expectAttempt(
      http("/admin/news/" + second + "/approve", {
        method: "POST",
        body: { newsId: second, version: 1 },
        cookie: editorCookie,
      }),
      "APPROVE",
      200,
    );
    await waitCache("REVALIDATED");
    const third = await createSubmittedStory();
    env.REVALIDATE_SECRET = undefined;
    await expectAttempt(
      http("/admin/news/" + third + "/approve", {
        method: "POST",
        body: { newsId: third, version: 1 },
        cookie: editorCookie,
      }),
      "APPROVE",
      200,
    );
    await expectAttempt(
      http(path + "/publish", {
        method: "POST",
        body: { newsId: story, version: 1 },
        cookie: editorCookie,
      }),
      "LEGACY_PUBLISH",
      403,
    );
    await expectAttempt(
      http("/admin/news", {
        method: "POST",
        body: { ...storyPayload, publicationStatus: "PUBLISHED" },
        cookie: reporterCookie,
      }),
      "LEGACY_CREATE",
      403,
    );
    await expectAttempt(
      http(path, {
        method: "PATCH",
        body: { expectedRevisionVersion: 1, publicationStatus: "PUBLISHED" },
        cookie: reporterCookie,
      }),
      "LEGACY_UPDATE",
      403,
    );
    // Ordinary saves and editorial actions are not publish attempts.
    assert.equal(
      (
        await http("/admin/news", {
          method: "POST",
          body: { title: "Unpublished draft" },
          cookie: reporterCookie,
        })
      ).status,
      201,
    );
    assert.equal(
      (await http(path, { method: "GET", cookie: editorCookie })).status,
      200,
    );

    // Wait until exact terminal metrics and cache outcomes have been persisted
    // by the finish listener, including mocked cache failure and missing secret.
    const deadline = Date.now() + 10_000;
    let rows = await prisma.publicationAttempt.findMany({
      where: { startedAt: { gte: from } },
    });
    while (
      (rows.length !== attempts.length ||
        rows.some((r) => !r.completedAt) ||
        rows.filter((r) => r.cacheOutcome !== null).length !== 3) &&
      Date.now() < deadline
    ) {
      await delay(30);
      rows = await prisma.publicationAttempt.findMany({
        where: { startedAt: { gte: from } },
      });
    }
    assert.equal(rows.length, attempts.length);
    assert.equal(new Set(rows.map((r) => r.id)).size, attempts.length);
    assert.ok(rows.every((r) => r.completedAt && r.outcome));
    assert.deepEqual(
      rows.map((r) => r.operation + ":" + r.httpStatus).sort(),
      attempts.map((a) => a.operation + ":" + a.status).sort(),
    );
    assert.equal(
      rows.filter((r) => r.cacheOutcome === "FAILED" && r.outcome === "SUCCESS")
        .length,
      1,
    );
    assert.equal(
      rows.filter((r) => r.cacheOutcome === "REVALIDATED").length,
      1,
    );
    assert.equal(
      rows.filter((r) => r.cacheOutcome === "NOT_CONFIGURED").length,
      1,
    );
    assert.equal(cacheRequests, 2);
    assert.ok(!JSON.stringify(rows).includes(privateMarker));

    // Synthetic feedback through actual contact submit and worker APIs.
    async function submit() {
      const r = await http("/public/contact", {
        method: "POST",
        body: {
          fullName: "Synthetic",
          email,
          topic: "feedback",
          message: privateMarker,
          captchaToken: "synthetic",
        },
      });
      assert.equal(r.status, 201, JSON.stringify(r.body));
      return BigInt(r.body.data.id);
    }
    const work = () =>
      http("/internal/contact-delivery/run", { token: secret });
    const retry = await submit();
    assert.equal((await work()).body.data.outcome, "retry");
    await prisma.contactDelivery.update({
      where: { submissionId: retry },
      data: { nextAttemptAt: new Date(Date.now() - 1000) },
    });
    mode = "accept";
    assert.equal((await work()).body.data.outcome, "accepted");
    await submit();
    mode = "failed";
    assert.equal((await work()).body.data.outcome, "failed");
    await submit();
    mode = "ambiguous";
    assert.equal((await work()).body.data.outcome, "needs_review");
    await submit(); // still PENDING
    await prisma.contactSubmission.create({
      data: {
        fullName: "Historical fixture",
        email,
        topic: "feedback",
        message: privateMarker,
      },
    });
    await prisma.publicationAttempt.create({
      data: { id: randomUUID(), operation: "APPROVE", startedAt: new Date() },
    });
    const to = new Date(Date.now() + 100);
    const report = await readPublicationFeedbackMetrics(from, to);
    const expected = Object.fromEntries(
      ["SUCCESS", "VALIDATION", "DENIED", "CONFLICT", "SERVICE"].map((o) => [
        o,
        attempts.filter((a) => classifyPublicationHttpOutcome(a.status) === o)
          .length,
      ]),
    );
    assert.deepEqual(report.publication, {
      terminalAttempts: attempts.length,
      success: expected.SUCCESS,
      validation: expected.VALIDATION,
      denied: expected.DENIED,
      conflict: expected.CONFLICT,
      service: expected.SERVICE,
      unfinished: 1,
      successRate: expected.SUCCESS / attempts.length,
      cacheRefresh: {
        revalidated: 1,
        failed: 1,
        notConfigured: 1,
        unobserved: 0,
      },
    });
    assert.deepEqual(report.feedback, {
      acceptedSubmissions: 5,
      outboxRows: 4,
      missingOutbox: 1,
      smtpAccepted: 1,
      pending: 1,
      sending: 0,
      failed: 1,
      needsReview: 1,
      blocked: 0,
      unresolvedDeliveries: 3,
      smtpAcceptanceRate: 1 / 5,
      attempts: {
        total: 4,
        claimed: 0,
        accepted: 1,
        retryable: 1,
        failed: 1,
        ambiguous: 1,
      },
    });
    assert.ok(!JSON.stringify(report).includes(privateMarker));
    assert.ok(!JSON.stringify(report).includes(email));
    assert.ok(!JSON.stringify(report).includes(secret));
    // Reproducible aggregate-only evidence for the launch runbook (#74).
    console.log("SYNTHETIC_LAUNCH_METRICS " + JSON.stringify(report));
    assert.ok(!logs.join("").includes(privateMarker));
    assert.ok(!logs.join("").includes(email));
    assert.ok(!logs.join("").includes(secret));
    assert.ok(logs.some((line) => line.includes("Editorial request failed")));
    const [guard] = await prisma.$queryRaw<
      {
        rls: boolean;
        deleteAllowed: boolean;
        operationUpdate: boolean;
        outcomeUpdate: boolean;
        attemptIndex: boolean;
      }[]
    >`
    SELECT (SELECT relrowsecurity FROM pg_class WHERE oid='public.publication_attempts'::regclass) AS rls,
      has_table_privilege(current_user,'public.publication_attempts','DELETE') AS "deleteAllowed",
      has_column_privilege(current_user,'public.publication_attempts','operation','UPDATE') AS "operationUpdate",
      has_column_privilege(current_user,'public.publication_attempts','outcome','UPDATE') AS "outcomeUpdate",
      to_regclass('public.idx_contact_delivery_attempt_started') IS NOT NULL AS "attemptIndex"
  `;
    assert.deepEqual(guard, {
      rls: true,
      deleteAllowed: false,
      operationUpdate: false,
      outcomeUpdate: true,
      attemptIndex: true,
    });
    console.log("PASS exact aggregate", JSON.stringify(report));
  },
);
