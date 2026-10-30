import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import {
  createHcpMedicalInquiryRequestSchema,
  hcpMedicalInquiryListQuerySchema,
  replyHcpMedicalInquiryRequestSchema,
  createHcpMedicalUploadRequestSchema,
  safetyReportIdParamSchema,
} from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";
import { requirePermissions } from "../../../middlewares/require-auth";
import { rateLimit } from "../../../middlewares/rate-limit";
import { toSafetyMedicalDto } from "../public/safety.service";
import {
  HcpMedicalInquiryError,
  hcpMedicalInquiryService,
  toHcpMedicalInquiryDto,
} from "./medical-inquiries.service";
import { medicalReplyAttachmentService } from "./medical-reply-attachments";
import { PrivateAttachmentError } from "../media/private-attachments";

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

function handleInquiryError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof HcpMedicalInquiryError || err instanceof PrivateAttachmentError) {
    return res.status(err.status).json({ error: err.message });
  }
  return next(err);
}

/** The signed-in HCP's own requests, newest first. */
hcpMedicalInquiriesRouter.get(
  "/",
  requirePermissions("hcp_medical_information.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.authContext?.user;
      if (!user) return res.status(401).json({ error: "Missing user" });
      const parsed = hcpMedicalInquiryListQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
      }
      const { data, total } = await hcpMedicalInquiryService.findPage(user, parsed.data);
      return res.json({
        data,
        meta: { page: parsed.data.page, pageSize: parsed.data.pageSize, total },
      });
    } catch (err) {
      return next(err);
    }
  },
);

hcpMedicalInquiriesRouter.get(
  "/:id",
  requirePermissions("hcp_medical_information.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.authContext?.user;
      if (!user) return res.status(401).json({ error: "Missing user" });
      const id = safetyReportIdParamSchema.safeParse(req.params.id);
      if (!id.success) return res.status(400).json({ error: "Validation failed", issues: id.error.issues });
      const report = await hcpMedicalInquiryService.findOwned(user, id.data);
      if (!report) return res.status(404).json({ error: "Medical information request not found" });
      return res.json({ data: toHcpMedicalInquiryDto(report) });
    } catch (err) {
      return next(err);
    }
  },
);

hcpMedicalInquiriesRouter.post(
  "/:id/replies",
  requirePermissions("hcp_medical_information.view"),
  rateLimit({
    name: "hcp-inquiry-reply:user",
    max: 30,
    window: "1 h",
    key: (req) => req.authContext?.user.id ?? null,
  }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.authContext?.user;
      if (!user) return res.status(401).json({ error: "Missing user" });
      const id = safetyReportIdParamSchema.safeParse(req.params.id);
      if (!id.success) return res.status(400).json({ error: "Validation failed", issues: id.error.issues });
      const parsed = replyHcpMedicalInquiryRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
      }
      const report = await hcpMedicalInquiryService.findOwned(user, id.data);
      if (!report) return res.status(404).json({ error: "Medical information request not found" });
      const updated = await hcpMedicalInquiryService.reply(user, report, parsed.data);
      return res.status(201).json({ data: toHcpMedicalInquiryDto(updated) });
    } catch (err) {
      return handleInquiryError(err, res, next);
    }
  },
);

/** Signed slot for uploading ONE reply attachment straight to private storage. */
hcpMedicalInquiriesRouter.post(
  "/uploads",
  requirePermissions("hcp_medical_information.view"),
  rateLimit({
    name: "hcp-inquiry-upload:user",
    max: 30,
    window: "1 h",
    key: (req) => req.authContext?.user.id ?? null,
  }),
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createHcpMedicalUploadRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
      }
      return res.status(201).json({ data: medicalReplyAttachmentService.createUpload(parsed.data) });
    } catch (err) {
      return handleInquiryError(err, res, next);
    }
  },
);

/** 5-minute download link for a file in one of the HCP's own requests. */
hcpMedicalInquiriesRouter.post(
  "/:id/attachments/:attachmentId/download",
  requirePermissions("hcp_medical_information.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.authContext?.user;
      if (!user) return res.status(401).json({ error: "Missing user" });
      const id = safetyReportIdParamSchema.safeParse(req.params.id);
      const attachmentId = safetyReportIdParamSchema.safeParse(req.params.attachmentId);
      if (!id.success || !attachmentId.success) {
        return res.status(400).json({ error: "Validation failed" });
      }
      const report = await hcpMedicalInquiryService.findOwned(user, id.data);
      const attachment = report?.conversations
        .flatMap((conversation) => conversation.attachments)
        .find((item) => String(item.id) === attachmentId.data);
      if (!attachment) return res.status(404).json({ error: "Attachment not found" });
      res.setHeader("Cache-Control", "no-store");
      return res.json({ data: medicalReplyAttachmentService.downloadLink(attachment) });
    } catch (err) {
      return next(err);
    }
  },
);
