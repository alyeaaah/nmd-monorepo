import { randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { waitUntil } from "@vercel/functions";
import { prisma } from "../../../config/prisma";
import type {
  PublicationAttemptOperation,
  PublicationAttemptOutcome,
  PublicationCacheOutcome,
} from "../../../generated/prisma/client";
import {
  PUBLIC_CACHE_TAGS,
  revalidatePublicSite,
} from "../../../lib/public-site-revalidation";

type Measurement = {
  id: string;
  operation: PublicationAttemptOperation;
  startedAt: Date;
  terminal?: Promise<void>;
};
function reportFailure(id: string, phase: "start" | "terminal" | "cache") {
  // No raw error, article ID, path, actor, credentials or request data.
  console.error(
    JSON.stringify({
      level: "error",
      event: "publication_metric_write_failed",
      requestId: id,
      phase,
    }),
  );
}

export function classifyPublicationHttpOutcome(
  status: number | null,
): PublicationAttemptOutcome {
  if (status === null) return "SERVICE";
  if (status >= 200 && status < 300) return "SUCCESS";
  if ([401, 403, 429].includes(status)) return "DENIED";
  if ([409, 412].includes(status)) return "CONFLICT";
  if (status >= 400 && status < 500) return "VALIDATION";
  return "SERVICE";
}

export function publicationOperation(
  req: Pick<Request, "method" | "originalUrl" | "body">,
  phase: "explicit" | "legacy",
): PublicationAttemptOperation | null {
  const path = req.originalUrl.split("?")[0];
  if (phase === "explicit" && req.method === "POST") {
    if (/^\/api\/v1\/admin\/news\/[^/]+\/approve\/?$/i.test(path))
      return "APPROVE";
    if (/^\/api\/v1\/admin\/news\/[^/]+\/publish\/?$/i.test(path))
      return "LEGACY_PUBLISH";
  }
  if (phase === "legacy" && req.body?.publicationStatus === "PUBLISHED") {
    if (req.method === "POST" && /^\/api\/v1\/admin\/news\/?$/i.test(path))
      return "LEGACY_CREATE";
    if (
      ["PUT", "PATCH"].includes(req.method) &&
      /^\/api\/v1\/admin\/news\/[^/]+\/?$/i.test(path)
    )
      return "LEGACY_UPDATE";
  }
  return null;
}

async function begin(
  operation: PublicationAttemptOperation,
  res: Response,
  next: NextFunction,
) {
  if (res.locals.publicationMeasurement) return next();
  const measurement: Measurement = {
    id: randomUUID(),
    operation,
    startedAt: new Date(),
  };
  res.locals.publicationMeasurement = measurement;
  let finalized = false;
  // Register exactly one terminal transition for this request, including auth,
  // JSON/parser and CSRF failures. finish normally precedes close. An aborted
  // response must not be counted as successful merely because status is 200.
  function terminal(httpStatus: number | null) {
    if (finalized) return;
    finalized = true;
    const outcome = classifyPublicationHttpOutcome(httpStatus);
    const completedAt = new Date();
    measurement.terminal = (async () => {
      try {
        // If start failed transiently, terminal upsert restores the row. Guard
        // against an already-finalized row even if a completion callback repeats.
        await prisma.$executeRaw`
          INSERT INTO public.publication_attempts(id,operation,started_at,outcome,http_status,completed_at)
          VALUES(${measurement.id}::uuid,${operation}::public.publication_attempt_operation,${measurement.startedAt},
                 ${outcome}::public.publication_attempt_outcome,${httpStatus},${completedAt})
          ON CONFLICT(id) DO UPDATE SET outcome=EXCLUDED.outcome,http_status=EXCLUDED.http_status,
            completed_at=EXCLUDED.completed_at
          WHERE publication_attempts.outcome IS NULL
        `;
      } catch {
        reportFailure(measurement.id, "terminal");
      }
    })();
    waitUntil(measurement.terminal);
  }
  res.once("finish", () => terminal(res.statusCode));
  res.once("close", () => {
    if (!res.writableFinished) terminal(null);
  });
  try {
    await prisma.$executeRaw`
      INSERT INTO public.publication_attempts(id,operation,started_at)
      VALUES(${measurement.id}::uuid,${operation}::public.publication_attempt_operation,${measurement.startedAt})
      ON CONFLICT(id) DO NOTHING
    `;
  } catch {
    reportFailure(measurement.id, "start");
  }
  // Measurement errors must not suppress or falsify the underlying operation.
  if (!res.destroyed) next();
}

/** Before body parsing/CSRF/auth for explicit routes. */
export function measureExplicitPublication(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const operation = publicationOperation(req, "explicit");
  if (operation) void begin(operation, res, next);
  else next();
}
/** After successful body parsing, before auth, for rejected legacy write intents. */
export function measureLegacyPublication(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const operation = publicationOperation(req, "legacy");
  if (operation) void begin(operation, res, next);
  else next();
}

const cacheResultMap = {
  revalidated: "REVALIDATED",
  failed: "FAILED",
  not_configured: "NOT_CONFIGURED",
} as const;
/** Preserve asynchronous cache refresh after an actual approval. This remains a
 * separate result from the DB publication. A failed refresh is not a failed
 * publication, and metrics persistence cannot prevent cache invalidation. */
export function refreshApprovedPublication(res: Response) {
  const measurement = res.locals.publicationMeasurement as
    Measurement | undefined;
  res.once("finish", () => {
    const work = (async () => {
      if (res.statusCode < 200 || res.statusCode >= 300) return;
      const result = await revalidatePublicSite([PUBLIC_CACHE_TAGS.news]);
      if (!measurement) return;
      await measurement.terminal;
      try {
        const cacheOutcome: PublicationCacheOutcome = cacheResultMap[result];
        await prisma.publicationAttempt.updateMany({
          where: {
            id: measurement.id,
            outcome: "SUCCESS",
            operation: "APPROVE",
            cacheOutcome: null,
          },
          data: { cacheOutcome },
        });
      } catch {
        reportFailure(measurement.id, "cache");
      }
    })();
    waitUntil(work);
  });
}
