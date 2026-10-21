import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import {
  hcpSpacePostQuerySchema,
  postCommentInputSchema,
  postIdSchema,
  postPageQuerySchema,
} from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import { PostServiceError } from "../posts/posts.service";
import { HcpSpaceServiceError, hcpSpacesService } from "./spaces.service";
import { hcpSpacePostsService } from "./space-posts.service";

export const hcpSpacePostsRouter = Router();
hcpSpacePostsRouter.use(requirePermissions("spaces.view"));
function handle(action: (req: Request, res: Response) => Promise<unknown>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await action(req, res);
    } catch (error) {
      if (
        error instanceof HcpSpaceServiceError ||
        error instanceof PostServiceError
      ) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      next(error);
    }
  };
}
hcpSpacePostsRouter.param("id", (_req, res, next, id) => {
  if (!postIdSchema.safeParse(id).success) {
    res.status(400).json({ error: "Invalid space ID" });
    return;
  }
  next();
});
hcpSpacePostsRouter.param("postId", (_req, res, next, id) => {
  if (!postIdSchema.safeParse(id).success) {
    res.status(400).json({ error: "Invalid post ID" });
    return;
  }
  next();
});
hcpSpacePostsRouter.get(
  "/:id",
  handle(async (req, res) =>
    res.json({
      data: await hcpSpacesService.get(
        req.authContext!.user.id,
        req.params.id!,
      ),
    }),
  ),
);
hcpSpacePostsRouter.get(
  "/:id/posts",
  handle(async (req, res) => {
    const query = hcpSpacePostQuerySchema.safeParse(req.query);
    if (!query.success)
      return res
        .status(400)
        .json({ error: "Validation failed", issues: query.error.issues });
    return res.json(
      await hcpSpacePostsService.list(
        req.authContext!.user.id,
        req.params.id!,
        query.data,
      ),
    );
  }),
);
hcpSpacePostsRouter.put(
  "/:id/posts/:postId/like",
  requirePermissions("spaces.update"),
  handle(async (req, res) =>
    res.json({
      data: await hcpSpacePostsService.like(
        req.authContext!.user.id,
        req.params.id!,
        req.params.postId!,
        true,
      ),
    }),
  ),
);
hcpSpacePostsRouter.delete(
  "/:id/posts/:postId/like",
  requirePermissions("spaces.update"),
  handle(async (req, res) =>
    res.json({
      data: await hcpSpacePostsService.like(
        req.authContext!.user.id,
        req.params.id!,
        req.params.postId!,
        false,
      ),
    }),
  ),
);
hcpSpacePostsRouter.get(
  "/:id/posts/:postId/comments",
  handle(async (req, res) => {
    const query = postPageQuerySchema.safeParse(req.query);
    if (!query.success)
      return res
        .status(400)
        .json({ error: "Validation failed", issues: query.error.issues });
    return res.json(
      await hcpSpacePostsService.comments(
        req.authContext!.user.id,
        req.params.id!,
        req.params.postId!,
        query.data,
      ),
    );
  }),
);
hcpSpacePostsRouter.post(
  "/:id/posts/:postId/comments",
  requirePermissions("spaces.update"),
  handle(async (req, res) => {
    const input = postCommentInputSchema.safeParse(req.body);
    if (!input.success)
      return res
        .status(400)
        .json({ error: "Validation failed", issues: input.error.issues });
    return res.status(201).json({
      data: await hcpSpacePostsService.comment(
        req.authContext!.user.id,
        req.params.id!,
        req.params.postId!,
        input.data.body,
      ),
    });
  }),
);
