import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import {
  contactDeliveryIdSchema,
  contactDeliveryReconcileSchema,
  contactDeliveryListQuerySchema,
} from "@repo/shared-schema";
import { env } from "../../../config/env";
import { prisma } from "../../../config/prisma";
import { requireAdmin } from "../../../middlewares/require-admin";
import { readSessionToken, verifySession } from "../auth/session";
import {
  runContactDelivery,
  reconcileContactDelivery,
} from "./contact-delivery.service";

export const contactDeliveryWorkerRouter = Router();
export const contactDeliveryAdminRouter = Router();
function noStore(_req: Request, res: Response, next: NextFunction) {
  res.set("Cache-Control", "no-store");
  return next();
}
function workerAuth(req: Request, res: Response, next: NextFunction) {
  // Cron uses GET with a bearer header; ignore cookies/query parameters.
  if (!env.CRON_SECRET)
    return res.status(503).json({ error: "Delivery worker unavailable" });
  const token = req.get("Authorization");
  if (!token || !token.startsWith("Bearer "))
    return res.status(401).json({ error: "Worker authorization required" });
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(token.slice(7)), digest(env.CRON_SECRET)))
    return res.status(401).json({ error: "Worker authorization required" });
  return next();
}
async function run(_req: Request, res: Response, next: NextFunction) {
  try {
    const result = await runContactDelivery();
    // Counts/status only; do not leak emails, message bodies, IDs or SMTP replies.
    return res
      .status(result.outcome === "disabled" ? 503 : 200)
      .json({ data: result });
  } catch (error) {
    return next(error);
  }
}
contactDeliveryWorkerRouter.use(noStore, workerAuth);
contactDeliveryWorkerRouter.get("/run", run);
contactDeliveryWorkerRouter.post("/run", run);

function requireInteractiveAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const token = readSessionToken(req),
    claims = token && verifySession(token);
  if (
    !req.authContext?.staffEligible ||
    !claims ||
    !claims.interactive ||
    claims.userId !== req.authContext.user.id
  )
    return res
      .status(403)
      .json({ error: "An interactive administrator session is required" });
  return next();
}
contactDeliveryAdminRouter.use(noStore, requireAdmin, requireInteractiveAdmin);
contactDeliveryAdminRouter.get("/", async (req, res, next) => {
  try {
    const parsed = contactDeliveryListQuerySchema.safeParse(req.query);
    if (!parsed.success)
      return res.status(400).json({ error: "Invalid delivery filters" });
    const { status, page } = parsed.data,
      pageSize = 25,
      where = { status };
    const [rows, total] = await prisma.$transaction(
      [
        prisma.contactDelivery.findMany({
          where,
          orderBy: [{ updatedAt: "asc" }, { submissionId: "asc" }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            submissionId: true,
            messageId: true,
            status: true,
            attemptCount: true,
            attemptLimit: true,
            nextAttemptAt: true,
            acceptedAt: true,
            safeCode: true,
          },
        }),
        prisma.contactDelivery.count({ where }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    return res.json({
      data: {
        data: rows.map((row) => ({
          submissionId: String(row.submissionId),
          messageId: row.messageId,
          status: row.status,
          attempts: row.attemptCount,
          attemptLimit: row.attemptLimit,
          nextAttemptAt: row.nextAttemptAt.toISOString(),
          acceptedAt: row.acceptedAt?.toISOString() ?? null,
          safeCode: row.safeCode,
        })),
        total,
        page,
        pageSize,
      },
    });
  } catch (error) {
    return next(error);
  }
});
contactDeliveryAdminRouter.get("/:id", async (req, res, next) => {
  try {
    const id = contactDeliveryIdSchema.safeParse(req.params.id);
    if (!id.success)
      return res.status(400).json({ error: "Invalid delivery ID" });
    const row = await prisma.contactDelivery.findUnique({
      where: { submissionId: BigInt(id.data) },
      include: {
        attempts: { orderBy: { attemptNumber: "asc" } },
        resolutions: { orderBy: { resolvedAt: "asc" } },
      },
    });
    if (!row) return res.status(404).json({ error: "Delivery not found" });
    return res.json({
      data: {
        submissionId: String(row.submissionId),
        messageId: row.messageId,
        status: row.status,
        attempts: row.attemptCount,
        attemptLimit: row.attemptLimit,
        nextAttemptAt: row.nextAttemptAt.toISOString(),
        acceptedAt: row.acceptedAt?.toISOString() ?? null,
        safeCode: row.safeCode,
        history: row.attempts.map((a) => ({
          attemptNumber: a.attemptNumber,
          outcome: a.outcome,
          safeCode: a.safeCode,
          startedAt: a.startedAt.toISOString(),
          finishedAt: a.finishedAt?.toISOString() ?? null,
        })),
        resolutions: row.resolutions.map((r) => ({
          actorId: r.actorId,
          outcome: r.outcome,
          previousStatus: r.previousStatus,
          previousAttemptCount: r.previousAttemptCount,
          resolvedAt: r.resolvedAt.toISOString(),
        })),
      },
    });
  } catch (error) {
    return next(error);
  }
});
contactDeliveryAdminRouter.post("/:id/reconcile", async (req, res, next) => {
  try {
    const id = contactDeliveryIdSchema.safeParse(req.params.id);
    const body = contactDeliveryReconcileSchema.safeParse(req.body);
    if (!id.success || !body.success)
      return res.status(400).json({ error: "Invalid reconciliation request" });
    const result = await reconcileContactDelivery({
      submissionId: BigInt(id.data),
      actorId: req.authContext!.user.id,
      tokenVersion: req.authContext!.user.tokenVersion,
      ...body.data,
    });
    return "error" in result
      ? res.status(result.status).json({ error: result.error })
      : res.json({ data: { reconciled: true } });
  } catch (error) {
    return next(error);
  }
});
