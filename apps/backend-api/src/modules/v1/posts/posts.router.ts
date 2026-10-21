import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import {
  postCommentInputSchema,
  postIdSchema,
  postInputSchema,
  postListQuerySchema,
  postPageQuerySchema,
  postSpaceQuerySchema,
} from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import { postsService, PostServiceError } from "./posts.service";

export const postsRouter = Router();
// All endpoints in this module require administrator-dashboard grants.
postsRouter.use(requirePermissions("post_management.view"));
function handle(action: (req: Request, res: Response) => Promise<unknown>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await action(req, res);
    } catch (error) {
      if (error instanceof PostServiceError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      next(error);
    }
  };
}
postsRouter.get(
  "/",
  handle(async (req, res) => {
    const query = postListQuerySchema.safeParse(req.query);
    if (!query.success)
      return res
        .status(400)
        .json({ error: "Validation failed", issues: query.error.issues });
    return res.json(
      await postsService.list(query.data, req.authContext!.user.id),
    );
  }),
);
postsRouter.get(
  "/spaces",
  handle(async (req, res) => {
    const query = postSpaceQuerySchema.safeParse(req.query);
    if (!query.success)
      return res
        .status(400)
        .json({ error: "Validation failed", issues: query.error.issues });
    return res.json(await postsService.spaces(query.data));
  }),
);
postsRouter.post(
  "/",
  requirePermissions("post_management.create"),
  handle(async (req, res) => {
    const input = postInputSchema.safeParse(req.body);
    if (!input.success)
      return res
        .status(400)
        .json({ error: "Validation failed", issues: input.error.issues });
    return res
      .status(201)
      .json({
        data: await postsService.create(input.data, req.authContext!.user.id),
      });
  }),
);
postsRouter.use("/:id", (req, res, next) => {
  if (!postIdSchema.safeParse(req.params.id).success) {
    res.status(400).json({ error: "Invalid post ID" });
    return;
  }
  next();
});
postsRouter.delete(
  "/:id",
  requirePermissions("post_management.delete"),
  handle(async (req, res) => {
    return res.json({ data: await postsService.remove(req.params.id!) });
  }),
);
postsRouter.put(
  "/:id/like",
  requirePermissions("post_management.update"),
  handle(async (req, res) => {
    return res.json({
      data: await postsService.like(
        req.params.id!,
        req.authContext!.user.id,
        true,
      ),
    });
  }),
);
postsRouter.delete(
  "/:id/like",
  requirePermissions("post_management.update"),
  handle(async (req, res) => {
    return res.json({
      data: await postsService.like(
        req.params.id!,
        req.authContext!.user.id,
        false,
      ),
    });
  }),
);
postsRouter.get(
  "/:id/comments",
  handle(async (req, res) => {
    const query = postPageQuerySchema.safeParse(req.query);
    if (!query.success)
      return res
        .status(400)
        .json({ error: "Validation failed", issues: query.error.issues });
    return res.json(await postsService.comments(req.params.id!, query.data));
  }),
);
postsRouter.post(
  "/:id/comments",
  requirePermissions("post_management.update"),
  handle(async (req, res) => {
    const input = postCommentInputSchema.safeParse(req.body);
    if (!input.success)
      return res
        .status(400)
        .json({ error: "Validation failed", issues: input.error.issues });
    return res
      .status(201)
      .json({
        data: await postsService.comment(
          req.params.id!,
          input.data.body,
          req.authContext!.user.id,
        ),
      });
  }),
);
postsRouter.delete(
  "/:id/comments/:commentId",
  requirePermissions("post_management.delete"),
  handle(async (req, res) => {
    const commentId = postIdSchema.safeParse(req.params.commentId);
    if (!commentId.success)
      return res.status(400).json({ error: "Invalid comment ID" });
    return res.json({
      data: await postsService.removeComment(
        req.params.id!,
        commentId.data,
        req.authContext!.user.id,
      ),
    });
  }),
);
