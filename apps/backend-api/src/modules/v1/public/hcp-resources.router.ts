import { Router } from "express";
import { publicHcpResourceQuerySchema } from "@repo/shared-schema";
import { publicHcpResourcesService } from "./hcp-resources.service";

/** Public card previews only. Full resources remain on the protected HCP routes. */
export const publicHcpResourcesRouter = Router();

for (const [path, list] of [
  ["/journals", publicHcpResourcesService.journals],
  ["/premium-contents", publicHcpResourcesService.premiumContents],
] as const) {
  publicHcpResourcesRouter.get(path, async (req, res, next) => {
    try {
      const parsed = publicHcpResourceQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: "Validation failed", issues: parsed.error.issues });
      }
      res.setHeader("Cache-Control", "no-store");
      return res.json(await list(parsed.data));
    } catch (error) {
      return next(error);
    }
  });
}
