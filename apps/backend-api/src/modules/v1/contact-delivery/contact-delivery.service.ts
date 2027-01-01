import { randomUUID } from "node:crypto";
import { prisma } from "../../../config/prisma";
import { runInTransaction } from "../../../config/transaction";
import { env } from "../../../config/env";
import type { Prisma } from "../../../generated/prisma/client";
import { sendNewsroomContactEmail } from "../notifications/email.service";
import { resolveAuthContextForUserId } from "../../../middlewares/require-auth";
import { ADMIN_ROLE_NAME, SUPER_ADMIN_ROLE_NAME } from "../roles/roles.service";

export const RETRY_DELAYS_MS = [60_000, 5 * 60_000] as const;
const LEASE_MS = 120_000;
const MAX_LIMIT = 6;

type Outcome = {
  kind: "ACCEPTED" | "RETRYABLE" | "FAILED" | "AMBIGUOUS";
  code: string | null;
};
const PRE_ACCEPT_COMMAND =
  /^(CONN|EHLO|HELO|STARTTLS|AUTH(?:\s|$)|MAIL FROM|RCPT TO)/i;
const REJECTION_COMMAND =
  /^(CONN|EHLO|HELO|STARTTLS|AUTH(?:\s|$)|MAIL FROM|RCPT TO|DATA)$/i;

/** Retry only when SMTP definitively did not accept the message. A timeout
 * during DATA/after an unknown phase may already have queued it. Do not retry
 * that automatically, even with a stable Message-ID (SMTP has no idempotency). */
export function classifyContactSmtpError(error: unknown): Outcome {
  const e = error as {
    code?: unknown;
    responseCode?: unknown;
    command?: unknown;
  } | null;
  const code = typeof e?.code === "string" ? e.code : "";
  const command = typeof e?.command === "string" ? e.command : "";
  const response = typeof e?.responseCode === "number" ? e.responseCode : 0;
  if (REJECTION_COMMAND.test(command) && response >= 400 && response < 500)
    return { kind: "RETRYABLE", code: "SMTP_TEMPORARY_REJECTION" };
  if (REJECTION_COMMAND.test(command) && response >= 500 && response < 600)
    return { kind: "FAILED", code: "SMTP_PERMANENT_REJECTION" };
  if (code === "EAUTH" && PRE_ACCEPT_COMMAND.test(command))
    return { kind: "FAILED", code: "SMTP_AUTH_FAILED" };
  if (
    ["ECONNECTION", "ETIMEDOUT", "EDNS", "ESOCKET"].includes(code) &&
    PRE_ACCEPT_COMMAND.test(command)
  )
    return { kind: "RETRYABLE", code: "SMTP_PRE_ACCEPT_TIMEOUT" };
  return { kind: "AMBIGUOUS", code: "SMTP_OUTCOME_UNKNOWN" };
}

function retryDelay(number: number) {
  return RETRY_DELAYS_MS[
    Math.min((number - 1) % 3, RETRY_DELAYS_MS.length - 1)
  ];
}
function configuration() {
  if (
    !env.CONTACT_DELIVERY_ENABLED ||
    !env.CONTACT_NEWSROOM_EMAIL ||
    !env.SMTP_HOST ||
    !env.SMTP_USERNAME ||
    !env.SMTP_PASSWORD
  )
    return null;
  return { recipient: env.CONTACT_NEWSROOM_EMAIL };
}

export type WorkerResult = {
  outcome:
    | "disabled"
    | "idle"
    | "accepted"
    | "retry"
    | "failed"
    | "needs_review"
    | "stale";
  expired: number;
  blocked: number;
};

type Claim = {
  submissionId: bigint;
  recipient: string;
  messageId: string;
  attemptCount: number;
  attemptLimit: number;
  claimToken: string;
};

/** Recover only by marking unknown, never by resending an abandoned claim. */
async function expireClaims(now: Date) {
  return runInTransaction(async (tx) => {
    const expired = await tx.contactDelivery.findMany({
      where: { status: "SENDING", leaseUntil: { lte: now } },
      take: 20,
      orderBy: { leaseUntil: "asc" },
      select: { submissionId: true, attemptCount: true, claimToken: true },
    });
    let count = 0;
    for (const row of expired) {
      const changed = await tx.contactDelivery.updateMany({
        where: {
          submissionId: row.submissionId,
          status: "SENDING",
          claimToken: row.claimToken,
          leaseUntil: { lte: now },
        },
        data: {
          status: "NEEDS_REVIEW",
          claimToken: null,
          leaseUntil: null,
          safeCode: "WORKER_LEASE_EXPIRED",
        },
      });
      if (!changed.count) continue;
      await tx.contactDeliveryAttempt.update({
        where: {
          submissionId_attemptNumber: {
            submissionId: row.submissionId,
            attemptNumber: row.attemptCount,
          },
        },
        data: {
          outcome: "AMBIGUOUS",
          safeCode: "WORKER_LEASE_EXPIRED",
          finishedAt: now,
        },
      });
      count++;
    }
    return count;
  });
}

async function claimOne(recipient: string, now: Date): Promise<Claim | null> {
  return runInTransaction(async (tx) => {
    const token = randomUUID(),
      lease = new Date(now.getTime() + LEASE_MS);
    // SKIP LOCKED plus guarded state transition ensures simultaneous workers
    // claim different rows. An attempt is recorded before any network call.
    const [row] = await tx.$queryRaw<Claim[]>`
      UPDATE public.contact_deliveries d
      SET status='SENDING',recipient=COALESCE(d.recipient,${recipient}),
          claim_token=${token}::uuid,lease_until=${lease},attempt_count=d.attempt_count+1,
          safe_code=NULL,updated_at=${now}
      WHERE d.submission_id = (
        SELECT submission_id FROM public.contact_deliveries
        WHERE status='PENDING' AND next_attempt_at<=${now} AND attempt_count<attempt_limit
          AND (recipient IS NULL OR recipient=${recipient})
        ORDER BY next_attempt_at,submission_id FOR UPDATE SKIP LOCKED LIMIT 1
      ) AND d.status='PENDING'
      RETURNING d.submission_id AS "submissionId",d.recipient,d.message_id AS "messageId",
                d.attempt_count AS "attemptCount",d.attempt_limit AS "attemptLimit",d.claim_token AS "claimToken"
    `;
    if (!row) return null;
    await tx.contactDeliveryAttempt.create({
      data: {
        submissionId: row.submissionId,
        attemptNumber: row.attemptCount,
        startedAt: now,
      },
    });
    return row;
  });
}

async function finish(
  claim: Claim,
  outcome: Outcome,
  now: Date,
): Promise<WorkerResult["outcome"]> {
  return runInTransaction(async (tx) => {
    const status =
      outcome.kind === "ACCEPTED"
        ? "SENT"
        : outcome.kind === "AMBIGUOUS"
          ? "NEEDS_REVIEW"
          : outcome.kind === "RETRYABLE" &&
              claim.attemptCount < claim.attemptLimit
            ? "PENDING"
            : "FAILED";
    const safeCode =
      outcome.kind === "RETRYABLE" && status === "FAILED"
        ? "RETRIES_EXHAUSTED"
        : outcome.code;
    const changed = await tx.contactDelivery.updateMany({
      where: {
        submissionId: claim.submissionId,
        status: "SENDING",
        claimToken: claim.claimToken,
      },
      data: {
        status,
        safeCode,
        claimToken: null,
        leaseUntil: null,
        acceptedAt: status === "SENT" ? now : null,
        ...(status === "PENDING"
          ? {
              nextAttemptAt: new Date(
                now.getTime() + retryDelay(claim.attemptCount),
              ),
            }
          : {}),
      },
    });
    if (!changed.count) return "stale";
    await tx.contactDeliveryAttempt.update({
      where: {
        submissionId_attemptNumber: {
          submissionId: claim.submissionId,
          attemptNumber: claim.attemptCount,
        },
      },
      data: { outcome: outcome.kind, safeCode: outcome.code, finishedAt: now },
    });
    return status === "SENT"
      ? "accepted"
      : status === "PENDING"
        ? "retry"
        : status === "FAILED"
          ? "failed"
          : "needs_review";
  });
}

export async function runContactDelivery(
  now: Date = new Date(),
): Promise<WorkerResult> {
  const expired = await expireClaims(now);
  const config = configuration();
  if (!config) return { outcome: "disabled", expired, blocked: 0 };
  // Never silently redirect an already-bound contact to a different inbox.
  const blocked = await prisma.$executeRaw`
    UPDATE public.contact_deliveries d
    SET status='BLOCKED',safe_code='RECIPIENT_CHANGED',updated_at=${now}
    WHERE d.submission_id IN (
      SELECT submission_id FROM public.contact_deliveries
      WHERE status='PENDING' AND recipient IS NOT NULL AND recipient<>${config.recipient}
      ORDER BY submission_id FOR UPDATE SKIP LOCKED LIMIT 20
    ) AND d.status='PENDING'
  `;
  const claim = await claimOne(config.recipient, now);
  if (!claim) return { outcome: "idle", expired, blocked };
  const submission = await prisma.contactSubmission.findUnique({
    where: { id: claim.submissionId },
  });
  if (!submission) return { outcome: "stale", expired, blocked };
  let outcome: Outcome;
  try {
    await sendNewsroomContactEmail({
      to: claim.recipient,
      messageId: claim.messageId,
      submissionId: String(claim.submissionId),
      topic: submission.topic,
      fullName: submission.fullName,
      organization: submission.organization,
      email: submission.email,
      message: submission.message,
      articleUrl: submission.articleUrl,
    });
    outcome = { kind: "ACCEPTED", code: null };
  } catch (error) {
    outcome = classifyContactSmtpError(error);
  }
  // A persistence failure after acceptance leaves a leased row. A later
  // invocation marks NEEDS_REVIEW; it must never issue a duplicate send.
  return {
    outcome: await finish(claim, outcome, new Date()),
    expired,
    blocked,
  };
}

const adminRoles = [ADMIN_ROLE_NAME, SUPER_ADMIN_ROLE_NAME];
export async function reconcileContactDelivery(input: {
  submissionId: bigint;
  actorId: string;
  tokenVersion: number;
  outcome: "CONFIRMED_ACCEPTED" | "CONFIRMED_NOT_ACCEPTED";
  expectedStatus: "FAILED" | "NEEDS_REVIEW" | "BLOCKED";
  expectedAttemptCount: number;
}) {
  return runInTransaction(
    async (tx) => {
      const actor = await resolveAuthContextForUserId(input.actorId, tx);
      if (
        !actor?.staffEligible ||
        actor.user.tokenVersion !== input.tokenVersion ||
        !actor.roleNames.some((role) => adminRoles.includes(role))
      )
        return { status: 403, error: "Administrator access required" } as const;
      const row = await tx.contactDelivery.findUnique({
        where: { submissionId: input.submissionId },
      });
      if (!row) return { status: 404, error: "Delivery not found" } as const;
      if (
        row.status !== input.expectedStatus ||
        row.attemptCount !== input.expectedAttemptCount
      )
        return {
          status: 409,
          error: "Delivery changed; inspect current status before reconciling",
        } as const;
      const now = new Date();
      const config = configuration();
      if (input.outcome === "CONFIRMED_NOT_ACCEPTED" && !config)
        return {
          status: 409,
          error:
            "Configure the approved newsroom recipient and delivery worker first",
        } as const;
      if (
        input.outcome === "CONFIRMED_ACCEPTED" &&
        (row.status !== "NEEDS_REVIEW" || !row.attemptCount)
      )
        return {
          status: 409,
          error: "Only an uncertain attempt may be confirmed accepted",
        } as const;
      const attemptLimit =
        input.outcome === "CONFIRMED_NOT_ACCEPTED"
          ? Math.min(
              MAX_LIMIT,
              Math.max(row.attemptLimit, row.attemptCount + 3),
            )
          : row.attemptLimit;
      if (
        input.outcome === "CONFIRMED_NOT_ACCEPTED" &&
        row.attemptCount >= attemptLimit
      )
        return {
          status: 409,
          error:
            "Maximum delivery attempts reached; handle manually without automatic resending",
        } as const;
      const data: Prisma.ContactDeliveryUpdateManyMutationInput =
        input.outcome === "CONFIRMED_ACCEPTED"
          ? {
              status: "SENT",
              acceptedAt: now,
              safeCode: "OPERATOR_CONFIRMED_ACCEPTED",
            }
          : {
              status: "PENDING",
              recipient: config!.recipient,
              attemptLimit,
              nextAttemptAt: now,
              safeCode: null,
            };
      const changed = await tx.contactDelivery.updateMany({
        where: {
          submissionId: row.submissionId,
          status: row.status,
          attemptCount: row.attemptCount,
        },
        data,
      });
      if (!changed.count)
        return {
          status: 409,
          error: "Delivery changed; inspect current status",
        } as const;
      await tx.contactDeliveryResolution.create({
        data: {
          submissionId: row.submissionId,
          actorId: input.actorId,
          outcome: input.outcome,
          previousStatus: row.status,
          previousAttemptCount: row.attemptCount,
          resolvedAt: now,
        },
      });
      return { status: 200 } as const;
    },
    { isolationLevel: "Serializable" },
  );
}
