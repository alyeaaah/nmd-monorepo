import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { createHcpMedicalInquiryRequestSchema } from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";
import { requirePermissions } from "../../../middlewares/require-auth";
import { rateLimit } from "../../../middlewares/rate-limit";
import { toSafetyMedicalDto } from "../public/safety.service";

export const hcpMedicalInquiriesRouter = Router();

/**
 * "Ask Medical Affairs" from the HCP overview. Creates a Medical Information
 * ticket (same queue as the public form) with the reporter identity taken from
 * the session, so it needs no captcha and cannot be spoofed.
 */
hcpMedicalInquiriesRouter.post(
  "/",
  requirePermissions("hcp_dashboard.view"),
  rateLimit({
    name: "hcp-inquiry:user",
    max: 10,
    window: "1 h",
    key: (req) => req.authContext?.user.id ?? null,
  }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.authContext?.user;
      if (!user) return res.status(401).json({ error: "Missing user" });
      const parsed = createHcpMedicalInquiryRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
      }
      const ticket = await prisma.safetyReportMedical.create({
        data: {
          status: "new",
          reporterType: "Healthcare professional",
          fullName: user.name.slice(0, 160),
          email: user.email,
          phone: user.profile?.phone ?? null,
          productName: parsed.data.productName?.trim() || null,
          question: parsed.data.question,
          consent: true,
        },
      });
      return res.status(201).json({ data: toSafetyMedicalDto(ticket) });
    } catch (err) {
      return next(err);
    }
  },
);
