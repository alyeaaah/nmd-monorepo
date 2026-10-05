 import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  createNewsSchema,
  newsIdParamSchema,
  newsListQuerySchema,
  publishNewsSchema,
  updateNewsSchema,
} from "./news.schema";
import {
  NewsServiceError,
  newsService,
  toNewsDto,
  toNewsListItemDto,
} from "./news.service";

export const newsRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

async function findNewsOr404(id: string, res: Response) {
  const parsedId = newsIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    validationError(res, parsedId.error.issues);
    return null;
  }

  const news = await newsService.findById(parsedId.data);
  if (!news) {
    res.status(404).json({ error: "News not found" });
    return null;
  }

  return news;
}

function handleNewsError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof NewsServiceError) {
    return res.status(err.status).json({ error: err.message });
  }

  return next(err);
}

newsRouter.get(
  "/",
  requirePermissions("news.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = newsListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { news, total } = await newsService.findPage(parsed.data);
      return res.json({
        data: news.map(toNewsListItemDto),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
      });
    } catch (err) {
      return handleNewsError(err, res, next);
    }
  },
);

newsRouter.get(
  "/:id",
  requirePermissions("news.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const news = await findNewsOr404(req.params.id, res);
      if (!news) return;

      return res.json({ data: toNewsDto(news) });
    } catch (err) {
      return handleNewsError(err, res, next);
    }
  },
);

newsRouter.post(
  "/",
  requirePermissions("news.create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createNewsSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const news = await newsService.create(parsed.data);
      return res.status(201).json({ data: toNewsDto(news) });
    } catch (err) {
      return handleNewsError(err, res, next);
    }
  },
);

async function updateNews(req: Request, res: Response, next: NextFunction) {
  try {
    const news = await findNewsOr404(req.params.id, res);
    if (!news) return;

    const parsed = updateNewsSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);

    const updatedNews = await newsService.update(news, parsed.data);
    return res.json({ data: toNewsDto(updatedNews) });
  } catch (err) {
    return handleNewsError(err, res, next);
  }
}

newsRouter.put("/:id", requirePermissions("news.update"), updateNews);
newsRouter.patch("/:id", requirePermissions("news.update"), updateNews);

newsRouter.post(
  "/:id/publish",
  requirePermissions("news.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const news = await findNewsOr404(req.params.id, res);
      if (!news) return;

      const parsed = publishNewsSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const publishedNews = await newsService.publish(news, parsed.data);
      return res.json({ data: toNewsDto(publishedNews) });
    } catch (err) {
      return handleNewsError(err, res, next);
    }
  },
);

newsRouter.delete(
  "/:id",
  requirePermissions("news.delete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const news = await findNewsOr404(req.params.id, res);
      if (!news) return;

      const deletedNews = await newsService.softDelete(news);
      return res.json({ data: toNewsDto(deletedNews) });
    } catch (err) {
      return handleNewsError(err, res, next);
    }
  },
);
