import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import {
  requireAuth,
  requirePermissions,
} from "../../../middlewares/require-auth";
import {
  changeSafetyReportStatusSchema,
  closeSafetyMedicalRequestSchema,
  createSafetyReportLogCommentSchema,
  sendSafetyMedicalResponseRequestSchema,
  safetyMedicalListQuerySchema,
  safetyReportIdParamSchema,
  safetyReportListQuerySchema,
  updateSafetyReportSchema,
} from "./safety.schema";
import {
  accountStatusForMedical,
  SafetyReportServiceError,
  safetyMedicalService,
  safetyReportService,
  toSafetyMedicalDetailDto,
  toSafetyReportDetailDto,
} from "./safety.service";
import { safetyAttachmentService } from "../public/safety-attachments.service";
import { privateDownloadLink } from "../media/private-attachments";

export const safetyReportsRouter = Router();
export const safetyMedicalRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function permissionForType(
  type: "side-effect" | "quality-issue",
  action: "view" | "update",
) {
  return type === "side-effect"
    ? (`safety_side_effects.${action}` as const)
    : (`safety_quality_issues.${action}` as const);
}

function reportTypeParam(report: { type: string }) {
  return report.type === "side_effect" ? "side-effect" : "quality-issue";
}

/** Status-history comments are only shown to people who can update the report. */
function canUpdateReport(req: Request, report: { type: string }) {
  return (req.authContext?.permissions ?? []).includes(
    permissionForType(reportTypeParam(report), "update"),
  );
}

async function findReportOr404(id: string, res: Response) {
  const parsedId = safetyReportIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    validationError(res, parsedId.error.issues);
    return null;
  }

  const report = await safetyReportService.findById(parsedId.data);
  if (!report) {
    res.status(404).json({ error: "Safety report not found" });
    return null;
  }

  return report;
}

async function findMedicalReportOr404(id: string, res: Response) {
  const parsedId = safetyReportIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    validationError(res, parsedId.error.issues);
    return null;
  }

  const report = await safetyMedicalService.findById(parsedId.data);
  if (!report) {
    res.status(404).json({ error: "Medical information request not found" });
    return null;
  }

  return report;
}

function handleSafetyError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof SafetyReportServiceError) {
    return res.status(err.status).json({ error: err.message });
  }

  return next(err);
}

safetyReportsRouter.get(
  "/",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = safetyReportListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      return requirePermissions(permissionForType(parsed.data.type, "view"))(
        req,
        res,
        async (err?: unknown) => {
          if (err) return next(err);
          const { listItems, total } = await safetyReportService.findPage(
            parsed.data,
          );
          return res.json({
            data: listItems,
            meta: {
              page: parsed.data.page,
              pageSize: parsed.data.pageSize,
              total,
            },
          });
        },
      );
    } catch (err) {
      return handleSafetyError(err, res, next);
    }
  },
);

safetyReportsRouter.get(
  "/:id",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await findReportOr404(req.params.id, res);
      if (!report) return;

      const permission = permissionForType(
        report.type === "side_effect" ? "side-effect" : "quality-issue",
        "view",
      );
      return requirePermissions(permission)(req, res, (err?: unknown) => {
        if (err) return next(err);
        return res.json({
          data: toSafetyReportDetailDto(report, {
            includeComments: canUpdateReport(req, report),
          }),
        });
      });
    } catch (err) {
      return handleSafetyError(err, res, next);
    }
  },
);

/**
 * Mints a 5-minute download link for one attachment. Files are stored
 * privately, so this (behind the report's view permission) is the only way
 * to open them. POST: every call creates a fresh link and must not be cached.
 */
safetyReportsRouter.post(
  "/:id/attachments/:attachmentId/download",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const attachmentId = safetyReportIdParamSchema.safeParse(req.params.attachmentId);
      if (!attachmentId.success) return validationError(res, attachmentId.error.issues);
      const report = await findReportOr404(req.params.id, res);
      if (!report) return;

      const permission = permissionForType(
        report.type === "side_effect" ? "side-effect" : "quality-issue",
        "view",
      );
      return requirePermissions(permission)(req, res, (err?: unknown) => {
        if (err) return next(err);
        const attachment = report.attachments.find(
          (item) => String(item.id) === attachmentId.data,
        );
        if (!attachment) {
          return res.status(404).json({ error: "Attachment not found" });
        }
        res.setHeader("Cache-Control", "no-store");
        return res.json({ data: safetyAttachmentService.downloadLink(attachment) });
      });
    } catch (err) {
      return handleSafetyError(err, res, next);
    }
  },
);

async function updateReport(req: Request, res: Response, next: NextFunction) {
  try {
    const report = await findReportOr404(req.params.id, res);
    if (!report) return;

    const parsed = updateSafetyReportSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);

    const type =
      report.type === "side_effect" ? "side-effect" : "quality-issue";
    return requirePermissions(permissionForType(type, "update"))(
      req,
      res,
      async (err?: unknown) => {
        if (err) return next(err);
        try {
          const updated = await safetyReportService.update(
            report,
            parsed.data,
            req.authContext,
          );
          return res.json({ data: toSafetyReportDetailDto(updated, { includeComments: true }) });
        } catch (updateErr) {
          return handleSafetyError(updateErr, res, next);
        }
      },
    );
  } catch (err) {
    return handleSafetyError(err, res, next);
  }
}

safetyReportsRouter.post(
  "/:id/logs/:logId/comments",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const logId = safetyReportIdParamSchema.safeParse(req.params.logId);
      if (!logId.success) return validationError(res, logId.error.issues);
      const report = await findReportOr404(req.params.id, res);
      if (!report) return;

      const parsed = createSafetyReportLogCommentSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      return requirePermissions(
        permissionForType(reportTypeParam(report), "update"),
      )(req, res, async (err?: unknown) => {
        if (err) return next(err);
        try {
          const updated = await safetyReportService.addLogComment(
            report,
            logId.data,
            parsed.data,
            req.authContext,
          );
          return res
            .status(201)
            .json({ data: toSafetyReportDetailDto(updated, { includeComments: true }) });
        } catch (commentErr) {
          return handleSafetyError(commentErr, res, next);
        }
      });
    } catch (err) {
      return handleSafetyError(err, res, next);
    }
  },
);

safetyReportsRouter.patch("/:id", updateReport);
safetyReportsRouter.put("/:id", updateReport);

safetyReportsRouter.post(
  "/:id/status",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await findReportOr404(req.params.id, res);
      if (!report) return;

      const parsed = changeSafetyReportStatusSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const type =
        report.type === "side_effect" ? "side-effect" : "quality-issue";
      return requirePermissions(permissionForType(type, "update"))(
        req,
        res,
        async (err?: unknown) => {
          if (err) return next(err);
          // The outer try/catch does not cover this callback: without its own
          // catch, a rejected promise here is unhandled and kills the process.
          try {
            const updated = await safetyReportService.changeStatus(
              report,
              parsed.data,
              req.authContext,
            );
            return res.json({ data: toSafetyReportDetailDto(updated, { includeComments: true }) });
          } catch (statusErr) {
            return handleSafetyError(statusErr, res, next);
          }
        },
      );
    } catch (err) {
      return handleSafetyError(err, res, next);
    }
  },
);

safetyMedicalRouter.get(
  "/",
  requirePermissions("safety_medical_information.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = safetyMedicalListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { listItems, total } = await safetyMedicalService.findPage(
        parsed.data,
      );
      return res.json({
        data: listItems,
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
      });
    } catch (err) {
      return handleSafetyError(err, res, next);
    }
  },
);

safetyMedicalRouter.get(
  "/:id",
  requirePermissions("safety_medical_information.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await findMedicalReportOr404(req.params.id, res);
      if (!report) return;

      const accountStatus = await accountStatusForMedical(report);
      return res.json({ data: toSafetyMedicalDetailDto(report, accountStatus) });
    } catch (err) {
      return handleSafetyError(err, res, next);
    }
  },
);

safetyMedicalRouter.post(
  "/:id/respond",
  requirePermissions("safety_medical_information.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await findMedicalReportOr404(req.params.id, res);
      if (!report) return;

      const parsed = sendSafetyMedicalResponseRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const updated = await safetyMedicalService.respond(
        report,
        parsed.data,
        req.authContext,
      );

      const accountStatus = await accountStatusForMedical(updated);
      return res.json({ data: toSafetyMedicalDetailDto(updated, accountStatus) });
    } catch (err) {
      return handleSafetyError(err, res, next);
    }
  },
);

safetyMedicalRouter.post(
  "/:id/close",
  requirePermissions("safety_medical_information.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await findMedicalReportOr404(req.params.id, res);
      if (!report) return;
      const parsed = closeSafetyMedicalRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const updated = await safetyMedicalService.close(
        report,
        parsed.data,
        req.authContext,
      );
      const accountStatus = await accountStatusForMedical(updated);
      return res.json({ data: toSafetyMedicalDetailDto(updated, accountStatus) });
    } catch (err) {
      return handleSafetyError(err, res, next);
    }
  },
);

/** 5-minute download link for a private file an HCP attached to a reply. */
safetyMedicalRouter.post(
  "/:id/attachments/:attachmentId/download",
  requirePermissions("safety_medical_information.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const attachmentId = safetyReportIdParamSchema.safeParse(req.params.attachmentId);
      if (!attachmentId.success) return validationError(res, attachmentId.error.issues);
      const report = await findMedicalReportOr404(req.params.id, res);
      if (!report) return;
      const attachment = report.conversations
        .flatMap((conversation) => conversation.attachments)
        .find((item) => String(item.id) === attachmentId.data);
      if (!attachment) return res.status(404).json({ error: "Attachment not found" });
      res.setHeader("Cache-Control", "no-store");
      return res.json({ data: privateDownloadLink(attachment) });
    } catch (err) {
      return handleSafetyError(err, res, next);
    }
  },
);
