import { NewsTopicError } from "../news-topics/news-topics.service";
import { NewsAuthorError } from "../news-authors/news-authors.service";
import { breakingPlacementService, BreakingPlacementError, setBreakingNoStore } from "./news-breaking.service";
import { createNewsSuggestionsRouter } from "./news-suggestions.router";
import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { newsHistoryQuerySchema, newsPreviewIdParamSchema, withdrawNewsRequestSchema, newsPreviewVersionParamSchema, newsRevisionTargetSchema, approveNewsRevisionSchema, returnNewsRevisionSchema, setHomepageLeadRequestSchema, cancelNewsScheduleSchema, approveScheduledNewsSchema, setBreakingPlacementSchema, clearBreakingPlacementSchema } from "@repo/shared-schema";
import { readCookie, SESSION_COOKIE, verifySession } from "../auth/session";
import { MediaRegistryError } from "../media/media-registry.service";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  createNewsSchema,
  newsIdParamSchema,
  newsListQuerySchema,
  updateNewsSchema,
} from "./news.schema";
import {
  NewsServiceError,
  newsService,
  toNewsDto,
  toNewsListItemDto,
} from "./news.service";

import { refreshApprovedPublication } from "../metrics/publication-attempts";
import { PUBLIC_CACHE_TAGS, revalidatePublicOnWrite, revalidatePublicSite } from "../../../lib/public-site-revalidation";

export const newsRouter = Router();
newsRouter.use(createNewsSuggestionsRouter());
const refreshNews = revalidatePublicOnWrite(PUBLIC_CACHE_TAGS.news);

function canPublish(req: Request): boolean {
  return req.authContext?.staffEligible === true &&
    req.authContext.permissions.includes("news.publish");
}

function interactiveSession(req: Request) {
  const token = readCookie(req, SESSION_COOKIE);
  const session = token ? verifySession(token) : null;
  return session?.interactive && session.userId === req.authContext?.user.id ? session : null;
}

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
  if (err instanceof NewsServiceError || err instanceof MediaRegistryError || err instanceof BreakingPlacementError || err instanceof NewsAuthorError || err instanceof NewsTopicError) {
    return res.status(err.status).json({ error: err.message });
  }

  return next(err);
}

newsRouter.get("/breaking", requirePermissions("news.view"), async (_req, res, next) => {
  setBreakingNoStore(res);
  try { return res.json({ data: await breakingPlacementService.get() }); }
  catch (err) { return handleNewsError(err, res, next); }
});

newsRouter.put("/breaking", requirePermissions("news.publish"), async (req, res, next) => {
  setBreakingNoStore(res);
  try {
    const session = interactiveSession(req);
    if (!session) return res.status(403).json({ error: "An interactive staff session is required" });
    const parsed = setBreakingPlacementSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);
    const state = await breakingPlacementService.set(parsed.data, session);
    refreshNews(req, res, () => {});
    return res.json({ data: state });
  } catch (err) { return handleNewsError(err, res, next); }
});

newsRouter.post("/breaking/clear", requirePermissions("news.publish"), async (req, res, next) => {
  setBreakingNoStore(res);
  try {
    const session = interactiveSession(req);
    if (!session) return res.status(403).json({ error: "An interactive staff session is required" });
    const parsed = clearBreakingPlacementSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);
    const state = await breakingPlacementService.clear(parsed.data.expectedVersion, session);
    refreshNews(req, res, () => {});
    return res.json({ data: state });
  } catch (err) { return handleNewsError(err, res, next); }
});

newsRouter.get(
  "/lead",
  requirePermissions("news.view"),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const news = await newsService.getHomepageLead();
      return res.json({ data: news ? toNewsDto(news) : null });
    } catch (err) {
      return handleNewsError(err, res, next);
    }
  },
);

newsRouter.post(
  "/lead",
  requirePermissions("news.publish"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = interactiveSession(req);
      if (!session) return res.status(403).json({ error: "An interactive staff session is required" });
      const body = setHomepageLeadRequestSchema.safeParse(req.body);
      if (!body.success) return validationError(res, body.error.issues);
      const news = await newsService.setHomepageLead(body.data.newsId, session);
      refreshNews(req, res, () => {});
      return res.json({ data: news ? toNewsDto(news) : null });
    } catch (err) {
      return handleNewsError(err, res, next);
    }
  },
);

newsRouter.delete(
  "/lead",
  requirePermissions("news.publish"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = interactiveSession(req);
      if (!session) return res.status(403).json({ error: "An interactive staff session is required" });
      const news = await newsService.setHomepageLead(null, session);
      refreshNews(req, res, () => {});
      return res.json({ data: news ? toNewsDto(news) : null });
    } catch (err) {
      return handleNewsError(err, res, next);
    }
  },
);

newsRouter.get(
  "/",
  requirePermissions("news.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = newsListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { news, total, reviewCounts } = await newsService.findPage(parsed.data);
      return res.json({
        data: news.map(toNewsListItemDto),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
          reviewCounts,
        },
      });
    } catch (err) {
      return handleNewsError(err, res, next);
    }
  },
);

newsRouter.get(
  "/:id/revisions/:version/preview",
  // Set privacy headers before authentication, including on auth errors.
  (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.vary("Cookie");
    res.vary("Authorization");
    next();
  },
  requirePermissions("news.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.authContext?.staffEligible) return res.status(403).json({ error: "Staff access required" });
      const id = newsPreviewIdParamSchema.safeParse(req.params.id);
      const version = newsPreviewVersionParamSchema.safeParse(req.params.version);
      if (!id.success) return validationError(res, id.error.issues);
      if (!version.success) return validationError(res, version.error.issues);
      const revision = await newsService.previewRevision(id.data, Number(version.data));
      if (!revision) return res.status(404).json({ error: "News revision not found" });
      return res.json({ data: revision });
    } catch (err) {
      return handleNewsError(err, res, next);
    }
  },
);

newsRouter.get(
  "/:id/history",
  (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.vary("Cookie");
    res.vary("Authorization");
    next();
  },
  requirePermissions("news.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.authContext?.staffEligible) return res.status(403).json({ error: "Staff access required" });
      const id = newsPreviewIdParamSchema.safeParse(req.params.id);
      const query = newsHistoryQuerySchema.safeParse(req.query);
      if (!id.success) return validationError(res, id.error.issues);
      if (!query.success) return validationError(res, query.error.issues);
      const history = await newsService.history(id.data, query.data);
      if (!history) return res.status(404).json({ error: "News not found" });
      return res.json(history);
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

      const news = await newsService.create(parsed.data, req.authContext?.user.id);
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

    const updatedNews = await newsService.update(news, parsed.data, req.authContext?.user.id);
    return res.json({ data: toNewsDto(updatedNews) });
  } catch (err) {
    return handleNewsError(err, res, next);
  }
}

newsRouter.put("/:id", requirePermissions("news.update"), updateNews);
newsRouter.patch("/:id", requirePermissions("news.update"), updateNews);

newsRouter.post(
  "/:id/withdraw",
  requirePermissions("news.update", "news.publish"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = interactiveSession(req);
      if (!session) return res.status(403).json({ error: "An interactive staff session is required" });
      const id = newsPreviewIdParamSchema.safeParse(req.params.id);
      const target = withdrawNewsRequestSchema.safeParse(req.body);
      if (!id.success) return validationError(res, id.error.issues);
      if (!target.success) return validationError(res, target.error.issues);
      if (target.data.newsId !== id.data) return res.status(409).json({ error: "Withdrawal belongs to a different story" });
      const result = await newsService.withdraw(BigInt(id.data), target.data, session);
      // The DB withdrawal is committed. Wait for the bounded cache purge
      // attempt so the publisher learns whether the public cache caught up.
      // Failure must not undo the transaction or encourage repeating it.
      const publicCacheRefresh = await revalidatePublicSite([PUBLIC_CACHE_TAGS.news]);
      return res.json({ data: toNewsDto(result), publicCacheRefresh });
    } catch (err) {
      return handleNewsError(err, res, next);
    }
  },
);

newsRouter.post(
  "/:id/publish",
  requirePermissions("news.update", "news.publish"),
  (_req, res) => res.status(403).json({ error: "Publication requires human review" }),
);

// Scheduling executes the same human approval gate but is not a live
// publication attempt, so it cannot pollute the immediate-release metrics.
newsRouter.post(
  "/:id/schedule", requirePermissions("news.publish"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = interactiveSession(req);
      if (!session) return res.status(403).json({ error: "An interactive staff session is required" });
      const id = newsIdParamSchema.safeParse(req.params.id);
      if (!id.success) return validationError(res, id.error.issues);
      const body = approveScheduledNewsSchema.safeParse(req.body);
      if (!body.success) return validationError(res, body.error.issues);
      if (body.data.newsId !== id.data) return res.status(409).json({ error: "Revision belongs to a different story" });
      const news = await newsService.review(BigInt(id.data), body.data.version, "approve", session,
        undefined, body.data.aiEvidenceReviewed === true, body.data.schedule);
      return res.json({ data: toNewsDto(news) });
    } catch (err) { return handleNewsError(err, res, next); }
  },
);

newsRouter.get(
  "/:id/schedule", requirePermissions("news.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = newsIdParamSchema.safeParse(req.params.id);
      if (!id.success) return validationError(res, id.error.issues);
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      return res.json({ data: await newsService.getSchedule(BigInt(id.data)) });
    } catch (err) { return handleNewsError(err, res, next); }
  },
);
newsRouter.post(
  "/:id/schedule/cancel", requirePermissions("news.publish"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = interactiveSession(req);
      if (!session) return res.status(403).json({ error: "An interactive staff session is required" });
      const id = newsIdParamSchema.safeParse(req.params.id);
      if (!id.success) return validationError(res, id.error.issues);
      const body = cancelNewsScheduleSchema.safeParse(req.body);
      if (!body.success) return validationError(res, body.error.issues);
      if (body.data.newsId !== id.data) return res.status(409).json({ error: "Schedule belongs to a different story" });
      return res.json({ data: await newsService.cancelSchedule(BigInt(id.data), body.data.version, body.data.scheduleId, session) });
    } catch (err) { return handleNewsError(err, res, next); }
  },
);

for (const action of ["submit", "return", "approve"] as const) {
  newsRouter.post(
    `/:id/${action}`,
    requirePermissions(action === "submit" ? "news.update" : "news.publish"),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        // The browser session is required. Bearer credentials are also used
        // by server-to-server callers and cannot record a human review.
        const token = readCookie(req, SESSION_COOKIE);
        const session = token ? verifySession(token) : null;
        if (!session?.interactive || session.userId !== req.authContext?.user.id) {
          return res.status(403).json({ error: "An interactive staff session is required" });
        }
        const id = newsIdParamSchema.safeParse(req.params.id);
        if (!id.success) return validationError(res, id.error.issues);
        const body = (action === "return" ? returnNewsRevisionSchema : action === "approve" ? approveNewsRevisionSchema : newsRevisionTargetSchema).safeParse(req.body);
        if (!body.success) return validationError(res, body.error.issues);
        if (body.data.newsId !== id.data) {
          return res.status(409).json({ error: "Revision belongs to a different story" });
        }
        const reason = "reason" in body.data ? body.data.reason as string : undefined;
        const news = await newsService.review(BigInt(id.data), body.data.version, action, session, reason, "aiEvidenceReviewed" in body.data && body.data.aiEvidenceReviewed === true);
        if (action === "approve") refreshApprovedPublication(res);
        return res.json({ data: toNewsDto(news) });
      } catch (err) {
        return handleNewsError(err, res, next);
      }
    },
  );
}

newsRouter.delete(
  "/:id",
  requirePermissions("news.delete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const news = await findNewsOr404(req.params.id, res);
      if (!news) return;

      const deletedNews = await newsService.softDelete(news, canPublish(req), Number(req.query.expectedRevisionVersion), req.authContext?.user.id);
      if (news.publicationStatus === "PUBLISHED") refreshNews(req, res, () => {});
      return res.json({ data: toNewsDto(deletedNews) });
    } catch (err) {
      return handleNewsError(err, res, next);
    }
  },
);
