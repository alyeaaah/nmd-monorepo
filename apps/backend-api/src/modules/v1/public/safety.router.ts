import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { env } from "../../../config/env";
import { authRateLimits } from "../../../middlewares/rate-limit";
import {
  createSafetyMedicalSchema,
  createSafetyReportSchema,
} from "./safety.schema";
import {
  publicSafetyService,
  toSafetyMedicalDto,
  toSafetyReportDto,
} from "./safety.service";

export const publicSafetyRouter = Router();

const CAPTCHA_ACTION = "safety_submit";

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

publicSafetyRouter.post(
  "/reports",
  authRateLimits.publicForm,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createSafetyReportSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);
      if (await captchaError(res, parsed.data.captchaToken)) return;

      const report = await publicSafetyService.createReport(parsed.data);
      return res.status(201).json({ data: toSafetyReportDto(report) });
    } catch (err) {
      return next(err);
    }
  },
);

publicSafetyRouter.post(
  "/medical-information",
  authRateLimits.publicForm,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createSafetyMedicalSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);
      if (await captchaError(res, parsed.data.captchaToken)) return;

      const report = await publicSafetyService.createMedical(parsed.data);
      return res.status(201).json({ data: toSafetyMedicalDto(report) });
    } catch (err) {
      return next(err);
    }
  },
);
