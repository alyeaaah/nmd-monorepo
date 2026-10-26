import { journalReadsService } from "../journals/journal-reads.service";
import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import {
  hcpJournalListQuerySchema,
  journalIdParamSchema,
  updateJournalReadStatusSchema,
} from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  JournalServiceError,
  journalService,
  toHcpJournalDetailDto,
  toHcpJournalListItemDto,
} from "../journals/journals.service";

export const hcpJournalsRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function handleJournalError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof JournalServiceError) {
    return res.status(err.status).json({ error: err.message });
  }

  return next(err);
}

hcpJournalsRouter.get(
  "/",
  requirePermissions("hcp_journals.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = hcpJournalListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { journals, total, years, categories } = await journalService.findHcpPage(
        parsed.data,
      );
      return res.json({
        data: journals.map(toHcpJournalListItemDto),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
        filters: {
          years,
          categories: categories.map((category) => ({
            id: category.id.toString(),
            name: category.name,
          })),
        },
      });
    } catch (err) {
      return handleJournalError(err, res, next);
    }
  },
);

hcpJournalsRouter.get(
  "/reads/recent",
  requirePermissions("hcp_journals.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.authContext?.user.id;
      if (!userId) return res.status(401).json({ error: "Missing user" });
      const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 5));
      return res.json({ data: await journalReadsService.recent(userId, limit) });
    } catch (err) {
      return handleJournalError(err, res, next);
    }
  },
);

hcpJournalsRouter.get(
  "/:id",
  requirePermissions("hcp_journals.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = req.params.id;
      if (!id)
        return validationError(res, [{ message: "Journal id is required" }]);

      const parsedId = journalIdParamSchema.safeParse(id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);

      const journal = await journalService.findPublishedById(parsedId.data);
      if (!journal) return res.status(404).json({ error: "Journal not found" });

      return res.json({ data: toHcpJournalDetailDto(journal) });
    } catch (err) {
      return handleJournalError(err, res, next);
    }
  },
);

hcpJournalsRouter.get(
  "/:id/read-status",
  requirePermissions("hcp_journals.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = journalIdParamSchema.safeParse(req.params.id);
      if (!id.success) return validationError(res, id.error.issues);
      const userId = req.authContext?.user.id;
      if (!userId) return res.status(401).json({ error: "Missing user" });
      return res.json({ data: await journalReadsService.get(userId, id.data) });
    } catch (err) {
      return handleJournalError(err, res, next);
    }
  },
);

hcpJournalsRouter.put(
  "/:id/read-status",
  requirePermissions("hcp_journals.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = journalIdParamSchema.safeParse(req.params.id);
      if (!id.success) return validationError(res, id.error.issues);
      const input = updateJournalReadStatusSchema.safeParse(req.body);
      if (!input.success) return validationError(res, input.error.issues);
      const userId = req.authContext?.user.id;
      if (!userId) return res.status(401).json({ error: "Missing user" });
      return res.json({
        data: await journalReadsService.set(userId, id.data, input.data.isRead),
      });
    } catch (err) {
      return handleJournalError(err, res, next);
    }
  },
);
