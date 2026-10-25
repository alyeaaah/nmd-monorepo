import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { env } from "../../../config/env";
import { authRateLimits } from "../../../middlewares/rate-limit";
import { createContactSubmissionRequestSchema } from "@repo/shared-schema";
import { publicContactService, toContactSubmissionDto } from "./contact.service";

export const publicContactRouter = Router();

const CAPTCHA_ACTION = "contact_submit";

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

async function verifyCaptcha(token: string) {
  if (!env.CAPTCHA_ENABLED) return true;
  if (!env.CAPTCHA_SECRET_KEY) return false;

  const params = new URLSearchParams({
    secret: env.CAPTCHA_SECRET_KEY,
    response: token,
  });

  const response = await fetch("https://www.google.com/recaptcha/api/siteverify", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params,
  });

  if (!response.ok) return false;

  const result = (await response.json()) as {
    success?: boolean;
    score?: number;
    action?: string;
  };

  return (
    result.success === true &&
    result.action === CAPTCHA_ACTION &&
    typeof result.score === "number" &&
    result.score >= env.CAPTCHA_MIN_SCORE
  );
}

async function captchaError(res: Response, token: string) {
  const isValid = await verifyCaptcha(token);
  if (isValid) return false;

  res.status(400).json({
    error: "Captcha verification failed. Please try again.",
  });
  return true;
}

publicContactRouter.post(
  "/contact",
  authRateLimits.publicForm,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createContactSubmissionRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);
      if (await captchaError(res, parsed.data.captchaToken)) return;

      const submission = await publicContactService.create(parsed.data);
      return res
        .status(201)
        .json({ data: toContactSubmissionDto(submission) });
    } catch (err) {
      return next(err);
    }
  },
);
