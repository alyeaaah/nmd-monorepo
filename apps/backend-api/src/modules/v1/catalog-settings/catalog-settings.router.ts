import { Router, type Request, type Response, type NextFunction } from "express";
import { catalogSettingsUpdateSchema } from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";
import { requireAdmin } from "../../../middlewares/require-admin";
import { readSessionToken, verifySession } from "../auth/session";
import { PUBLIC_CACHE_TAGS, revalidatePublicSite } from "../../../lib/public-site-revalidation";

export const publicCatalogSettingsRouter = Router();
export const adminCatalogSettingsRouter = Router();

async function readSettings(_req: Request, res: Response, next: NextFunction) {
  res.set("Cache-Control", "no-store");
  try {
    const data = await prisma.catalogSettings.findUniqueOrThrow({
      where: { id: 1 }, select: { showProducts: true },
    });
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
}

function requireInteractiveAdministrator(req: Request, res: Response, next: NextFunction) {
  const token = readSessionToken(req);
  const session = token && verifySession(token);
  if (!req.authContext?.staffEligible || !session || !session.interactive ||
      session.userId !== req.authContext.user.id) {
    return res.status(403).json({ error: "An interactive administrator session is required" });
  }
  return next();
}

publicCatalogSettingsRouter.get("/", readSettings);
adminCatalogSettingsRouter.use(requireAdmin, requireInteractiveAdministrator);
adminCatalogSettingsRouter.get("/", readSettings);
adminCatalogSettingsRouter.put("/", async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  try {
    const parsed = catalogSettingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
    // The singleton exists from migration. Failure/missing row is not success.
    const data = await prisma.catalogSettings.update({
      where: { id: 1 }, data: parsed.data, select: { showProducts: true },
    });
    const publicCacheRefresh = await revalidatePublicSite([PUBLIC_CACHE_TAGS.products]);
    return res.json({ data: { ...data, publicCacheRefresh } });
  } catch (err) {
    return next(err);
  }
});
