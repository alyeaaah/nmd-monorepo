import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { env } from "../../../config/env";
import { safetyAttachmentService } from "../public/safety-attachments.service";

/** Scheduled jobs, called by Vercel Cron (see vercel.json). */
export const cronRouter = Router();

function authorizedCron(req: Request) {
  if (!env.CRON_SECRET) return false;
  const expected = Buffer.from(`Bearer ${env.CRON_SECRET}`);
  const actual = Buffer.from(req.headers.authorization ?? "");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

cronRouter.use((req: Request, res: Response, next: NextFunction) => {
  if (!authorizedCron(req)) return res.status(401).json({ error: "Unauthorized" });
  res.setHeader("Cache-Control", "no-store");
  return next();
});

/** Deletes supporting-file uploads that were never submitted with a report. */
cronRouter.get(
  "/safety-attachments-cleanup",
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await safetyAttachmentService.deleteAbandonedUploads();
      console.info(JSON.stringify({ level: "info", message: "safety attachment cleanup", ...result }));
      return res.json({ data: result });
    } catch (err) {
      return next(err);
    }
  },
);
