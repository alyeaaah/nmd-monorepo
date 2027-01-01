import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { verifyCaptcha } from "../../../lib/captcha";
import { authRateLimits } from "../../../middlewares/rate-limit";
import { env } from "../../../config/env";
import { createContactSubmissionRequestSchema, normalizeContactArticleUrl } from "@repo/shared-schema";
import { publicContactService, toContactSubmissionDto } from "./contact.service";

export const publicContactRouter = Router();

const CAPTCHA_ACTION = "contact_submit";

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

async function captchaError(res: Response, token: string) {
  const isValid = await verifyCaptcha(token, CAPTCHA_ACTION);
  if (isValid) return false;

  res.status(400).json({
    error: "Captcha verification failed. Please try again.",
  });
  return true;
}

publicContactRouter.post(
  "/",
  authRateLimits.publicForm,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createContactSubmissionRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);
      const rawUrl = parsed.data.articleUrl;
      const articleUrl = rawUrl ? normalizeContactArticleUrl(rawUrl, env.PUBLIC_SITE_URL) : null;
      if (rawUrl && !articleUrl) {
        return validationError(res, [{ code: "custom", path: ["articleUrl"],
          message: "Enter a public NMDC Feed article URL." }]);
      }
      if (await captchaError(res, parsed.data.captchaToken)) return;

      // A committed submission and outbox record are the durable handoff. Delivery runs outside this request.
      const submission = await publicContactService.create({ ...parsed.data, articleUrl });
      return res
        .status(201)
        .json({ data: toContactSubmissionDto(submission) });
    } catch (err) {
      return next(err);
    }
  },
);
