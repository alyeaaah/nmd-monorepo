import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  createJournalSchema,
  journalIdParamSchema,
  journalListQuerySchema,
  publishJournalSchema,
  updateJournalSchema,
} from "./journals.schema";
import {
  JournalServiceError,
  journalService,
  toJournalDto,
  toJournalListItemDto,
} from "./journals.service";

export const journalsRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

async function findJournalOr404(id: string, res: Response) {
  const parsedId = journalIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    validationError(res, parsedId.error.issues);
    return null;
  }

  const journal = await journalService.findById(parsedId.data);
  if (!journal) {
    res.status(404).json({ error: "Journal not found" });
    return null;
  }

  return journal;
}

function handleJournalError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof JournalServiceError) {
    return res.status(err.status).json({ error: err.message });
  }

  return next(err);
}

journalsRouter.get(
  "/",
  requirePermissions("journals.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = journalListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { journals, total } = await journalService.findPage(parsed.data);
      return res.json({
        data: journals.map(toJournalListItemDto),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
      });
    } catch (err) {
      return handleJournalError(err, res, next);
    }
  },
);

journalsRouter.get(
  "/:id",
  requirePermissions("journals.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const journal = await findJournalOr404(req.params.id, res);
      if (!journal) return;

      return res.json({ data: toJournalDto(journal) });
    } catch (err) {
      return handleJournalError(err, res, next);
    }
  },
);

journalsRouter.post(
  "/",
  requirePermissions("journals.create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createJournalSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const journal = await journalService.create(parsed.data);
      return res.status(201).json({ data: toJournalDto(journal) });
    } catch (err) {
      return handleJournalError(err, res, next);
    }
  },
);

async function updateJournal(req: Request, res: Response, next: NextFunction) {
  try {
    const journal = await findJournalOr404(req.params.id, res);
    if (!journal) return;

    const parsed = updateJournalSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);

    const updatedJournal = await journalService.update(journal, parsed.data);
    return res.json({ data: toJournalDto(updatedJournal) });
  } catch (err) {
    return handleJournalError(err, res, next);
  }
}

journalsRouter.put("/:id", requirePermissions("journals.update"), updateJournal);
journalsRouter.patch("/:id", requirePermissions("journals.update"), updateJournal);

journalsRouter.post(
  "/:id/publish",
  requirePermissions("journals.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const journal = await findJournalOr404(req.params.id, res);
      if (!journal) return;

      const parsed = publishJournalSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const publishedJournal = await journalService.publish(journal, parsed.data);
      return res.json({ data: toJournalDto(publishedJournal) });
    } catch (err) {
      return handleJournalError(err, res, next);
    }
  },
);

journalsRouter.delete(
  "/:id",
  requirePermissions("journals.delete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const journal = await findJournalOr404(req.params.id, res);
      if (!journal) return;

      const deletedJournal = await journalService.softDelete(journal);
      return res.json({ data: toJournalDto(deletedJournal) });
    } catch (err) {
      return handleJournalError(err, res, next);
    }
  },
);
