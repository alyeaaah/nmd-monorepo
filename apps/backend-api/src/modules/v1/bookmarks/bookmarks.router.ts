import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import {
  bookmarkContentParamsSchema,
  bookmarkListQuerySchema,
  createBookmarkRequestSchema,
} from "@repo/shared-schema";
import { requireAuth } from "../../../middlewares/require-auth";
import {
  BookmarkServiceError,
  bookmarkService,
  toBookmarkDto,
  bookmarkTitleKey,
} from "./bookmarks.service";

export const bookmarksRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function currentUserId(req: Request) {
  return req.authContext?.user.id;
}

function handleBookmarkError(
  err: unknown,
  res: Response,
  next: NextFunction,
) {
  if (err instanceof BookmarkServiceError) {
    return res.status(err.status).json({ error: err.message });
  }

  return next(err);
}

bookmarksRouter.get(
  "/",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ error: "Missing user" });

      const parsed = bookmarkListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { bookmarks, total, titles } = await bookmarkService.findPage(
        userId,
        parsed.data,
      );
      return res.json({
        data: bookmarks.map((bookmark) =>
          toBookmarkDto(
            bookmark,
            titles.get(bookmarkTitleKey(bookmark.contentType, bookmark.contentId)) ?? null,
          ),
        ),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
      });
    } catch (err) {
      return handleBookmarkError(err, res, next);
    }
  },
);

bookmarksRouter.post(
  "/",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ error: "Missing user" });

      const parsed = createBookmarkRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const bookmark = await bookmarkService.create(userId, parsed.data);
      return res.status(201).json({ data: toBookmarkDto(bookmark) });
    } catch (err) {
      return handleBookmarkError(err, res, next);
    }
  },
);

bookmarksRouter.delete(
  "/:contentType/:contentId",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ error: "Missing user" });

      const parsed = bookmarkContentParamsSchema.safeParse(req.params);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const removed = await bookmarkService.remove(userId, parsed.data);
      return res.json({ data: { removed } });
    } catch (err) {
      return handleBookmarkError(err, res, next);
    }
  },
);
