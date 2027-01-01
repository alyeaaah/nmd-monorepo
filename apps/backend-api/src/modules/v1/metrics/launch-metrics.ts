import { prisma } from "../../../config/prisma";

/** All periods are half-open UTC [from,to). One SQL statement gives a consistent
 * database snapshot. Only aggregates leave the database; no identities,
 * payloads, message IDs or reader contact data enter the report.
 */
export async function readPublicationFeedbackMetrics(from: Date, to: Date) {
  if (
    !Number.isFinite(from.getTime()) ||
    !Number.isFinite(to.getTime()) ||
    from >= to
  )
    throw new Error("Expected an increasing UTC time window");
  const [row] = await prisma.$queryRaw<Record<string, bigint>[]>`
    WITH publication AS (
      SELECT count(*) FILTER (WHERE outcome='SUCCESS') AS success,
             count(*) FILTER (WHERE outcome='VALIDATION') AS validation,
             count(*) FILTER (WHERE outcome='DENIED') AS denied,
             count(*) FILTER (WHERE outcome='CONFLICT') AS conflict,
             count(*) FILTER (WHERE outcome='SERVICE') AS service,
             count(*) FILTER (WHERE operation='APPROVE' AND outcome='SUCCESS' AND cache_outcome='REVALIDATED') AS cache_ok,
             count(*) FILTER (WHERE operation='APPROVE' AND outcome='SUCCESS' AND cache_outcome='FAILED') AS cache_failed,
             count(*) FILTER (WHERE operation='APPROVE' AND outcome='SUCCESS' AND cache_outcome='NOT_CONFIGURED') AS cache_not_configured,
             count(*) FILTER (WHERE operation='APPROVE' AND outcome='SUCCESS' AND cache_outcome IS NULL) AS cache_unobserved
      FROM public.publication_attempts
      WHERE completed_at>=${from} AND completed_at<${to}
    ), unfinished AS (
      SELECT count(*) AS unfinished
      FROM public.publication_attempts
      WHERE started_at>=${from} AND started_at<${to} AND completed_at IS NULL
    ), contact_cohort AS (
      SELECT count(*) AS accepted_submissions,
             count(d.submission_id) AS outbox_rows,
             count(*) FILTER (WHERE d.submission_id IS NULL) AS missing_outbox,
             count(*) FILTER (WHERE d.status='SENT') AS sent,
             count(*) FILTER (WHERE d.status='PENDING') AS pending,
             count(*) FILTER (WHERE d.status='SENDING') AS sending,
             count(*) FILTER (WHERE d.status='FAILED') AS delivery_failed,
             count(*) FILTER (WHERE d.status='NEEDS_REVIEW') AS needs_review,
             count(*) FILTER (WHERE d.status='BLOCKED') AS blocked
      FROM public."contact-submissions" s
      LEFT JOIN public.contact_deliveries d ON d.submission_id=s.id
      WHERE s.created_at>=${from} AND s.created_at<${to}
    ), attempts AS (
      SELECT count(*) AS attempts,
             count(*) FILTER (WHERE outcome='CLAIMED') AS attempt_claimed,
             count(*) FILTER (WHERE outcome='ACCEPTED') AS attempt_accepted,
             count(*) FILTER (WHERE outcome='RETRYABLE') AS attempt_retryable,
             count(*) FILTER (WHERE outcome='FAILED') AS attempt_failed,
             count(*) FILTER (WHERE outcome='AMBIGUOUS') AS attempt_ambiguous
      FROM public.contact_delivery_attempts
      WHERE started_at>=${from} AND started_at<${to}
    )
    SELECT * FROM publication CROSS JOIN unfinished CROSS JOIN contact_cohort CROSS JOIN attempts
  `;
  const count = (key: string) => {
    const value = Number(row[key]);
    if (!Number.isSafeInteger(value) || value < 0)
      throw new Error("Metric exceeds safe numeric range");
    return value;
  };
  const success = count("success"),
    validation = count("validation"),
    denied = count("denied"),
    conflict = count("conflict"),
    service = count("service");
  const total = success + validation + denied + conflict + service;
  const pending = count("pending"),
    sending = count("sending"),
    failed = count("delivery_failed"),
    needsReview = count("needs_review"),
    blocked = count("blocked");
  const acceptedSubmissions = count("accepted_submissions"),
    sent = count("sent"),
    outboxRows = count("outbox_rows");
  return {
    period: { from: from.toISOString(), to: to.toISOString() },
    publication: {
      terminalAttempts: total,
      success,
      validation,
      denied,
      conflict,
      service,
      unfinished: count("unfinished"),
      successRate: total ? success / total : null,
      cacheRefresh: {
        revalidated: count("cache_ok"),
        failed: count("cache_failed"),
        notConfigured: count("cache_not_configured"),
        unobserved: count("cache_unobserved"),
      },
    },
    feedback: {
      acceptedSubmissions,
      outboxRows,
      missingOutbox: count("missing_outbox"),
      // SMTP acceptance, not proven inbox arrival; snapshot of cohort now.
      smtpAccepted: sent,
      pending,
      sending,
      failed,
      needsReview,
      blocked,
      unresolvedDeliveries: pending + sending + failed + needsReview + blocked,
      smtpAcceptanceRate: acceptedSubmissions
        ? sent / acceptedSubmissions
        : null,
      attempts: {
        total: count("attempts"),
        claimed: count("attempt_claimed"),
        accepted: count("attempt_accepted"),
        retryable: count("attempt_retryable"),
        failed: count("attempt_failed"),
        ambiguous: count("attempt_ambiguous"),
      },
    },
  };
}
