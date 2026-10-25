import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import {
  isPremiumContentShareSlug,
  parseSpacePostShareSlug,
  type ShareLinkDto,
} from "@repo/shared-schema";
import { clientIp, rateLimit } from "../../../middlewares/rate-limit";
import { shareLinksService } from "./share-links.service";

export const publicShareLinksRouter = Router();

// Normal traffic is the public site's cached server fetch, so this is only hit
// on cache misses. The limit slows down slug guessing.
publicShareLinksRouter.use(
  rateLimit({ name: "share-link:ip", max: 60, window: "1 m", key: clientIp }),
);

const notFound = (res: Response) => res.status(404).json({ error: "Not found" });

function send(res: Response, link: ShareLinkDto | null) {
  if (!link) return notFound(res);
  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300, stale-while-revalidate=3600");
  return res.json({ data: link });
}

publicShareLinksRouter.get(
  "/premium-contents/:slug",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const slug = req.params.slug ?? "";
      if (!isPremiumContentShareSlug(slug)) return notFound(res);
      return send(res, await shareLinksService.premiumContent(slug));
    } catch (err) {
      return next(err);
    }
  },
);

publicShareLinksRouter.get(
  "/space-posts/:shareSlug",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = parseSpacePostShareSlug(req.params.shareSlug ?? "");
      if (!parsed) return notFound(res);
      return send(res, await shareLinksService.spacePost(parsed.spaceSlug, parsed.postId));
    } catch (err) {
      return next(err);
    }
  },
);
