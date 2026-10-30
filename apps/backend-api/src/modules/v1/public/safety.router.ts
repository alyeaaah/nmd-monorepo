import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { verifyCaptcha } from "../../../lib/captcha";
import { authRateLimits } from "../../../middlewares/rate-limit";
import {
  createSafetyMedicalSchema,
  createSafetyReportSchema,
  createSafetyUploadSchema,
} from "./safety.schema";
import {
  SafetyAttachmentError,
  safetyAttachmentService,
} from "./safety-attachments.service";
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

function handleAttachmentError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof SafetyAttachmentError) {
    return res.status(err.status).json({ error: err.message });
  }
  return next(err);
}

async function captchaError(res: Response, token: string) {
  const isValid = await verifyCaptcha(token, CAPTCHA_ACTION);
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
      if (
        parsed.data.type === "quality-issue" &&
        parsed.data.attachmentTokens.length === 0
      ) {
        return validationError(res, [
          {
            path: ["attachmentTokens"],
            message: "Please attach at least one supporting file.",
          },
        ]);
      }
      if (await captchaError(res, parsed.data.captchaToken)) return;

      const attachments = await safetyAttachmentService.claim(
        parsed.data.attachmentTokens,
      );
      const report = await publicSafetyService.createReport(
        parsed.data,
        attachments,
      );
      return res.status(201).json({ data: toSafetyReportDto(report) });
    } catch (err) {
      return handleAttachmentError(err, res, next);
    }
  },
);

/**
 * Signed slot for uploading ONE supporting file straight to storage. The file
 * only becomes part of a report when its token is submitted and re-checked.
 */
publicSafetyRouter.post(
  "/uploads",
  authRateLimits.publicUpload,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createSafetyUploadSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);
      if (await captchaError(res, parsed.data.captchaToken)) return;

      return res
        .status(201)
        .json({ data: safetyAttachmentService.createUpload(parsed.data) });
    } catch (err) {
      return handleAttachmentError(err, res, next);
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
