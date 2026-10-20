import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { requirePermissions } from "../../../middlewares/require-auth";
import { requireSuperAdmin } from "../../../middlewares/require-admin";
import { toUserDto, UserServiceError, usersService } from "./users.service";
import {
  createUserSchema,
  removeStaffRequestSchema,
  setUserRolesSchema,
  staffListQuerySchema,
  staffRoleOptionsQuerySchema,
  updateStaffRequestSchema,
} from "./users.schema";

export const usersRouter = Router();
export const hardDeleteUsersRouter = Router();
const userIdSchema = z.string().uuid();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function handleUserServiceError(
  err: unknown,
  res: Response,
  next: NextFunction,
) {
  if (err instanceof UserServiceError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  return next(err);
}

usersRouter.get(
  "/",
  requirePermissions("cms_staff.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = staffListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { users, total } = await usersService.findPage(parsed.data);
      res.json({
        data: users.map(toUserDto),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

usersRouter.get(
  "/roles/options",
  requirePermissions("cms_staff.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = staffRoleOptionsQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      if (!req.authContext) {
        return res
          .status(401)
          .json({ error: "Invalid or missing bearer token" });
      }

      const roles = await usersService.listAssignableRoleOptions(
        parsed.data,
        req.authContext,
      );
      return res.json({ data: roles });
    } catch (err) {
      return handleUserServiceError(err, res, next);
    }
  },
);

usersRouter.post(
  "/:id/invitation",
  requirePermissions("cms_staff.create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsedId = userIdSchema.safeParse(req.params.id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);

      const invitation = await usersService.retryStaffInvitation(parsedId.data);
      return res.json({ data: invitation });
    } catch (err) {
      return handleUserServiceError(err, res, next);
    }
  },
);

usersRouter.get(
  "/:id",
  requirePermissions("cms_staff.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsedId = userIdSchema.safeParse(req.params.id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);

      const user = await usersService.findById(parsedId.data);
      if (!user) return res.status(404).json({ error: "User not found" });
      res.json({ data: toUserDto(user) });
    } catch (err) {
      next(err);
    }
  },
);

usersRouter.post(
  "/",
  requirePermissions("cms_staff.create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createUserSchema.safeParse(req.body);
      if (!parsed.success) {
        return validationError(res, parsed.error.issues);
      }

      if (!req.authContext) {
        return res
          .status(401)
          .json({ error: "Invalid or missing bearer token" });
      }

      const user = await usersService.create(parsed.data, req.authContext);
      res.status(201).json({ data: toUserDto(user) });
    } catch (err) {
      return handleUserServiceError(err, res, next);
    }
  },
);

usersRouter.patch(
  "/:id",
  requirePermissions("cms_staff.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsedId = userIdSchema.safeParse(req.params.id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);

      const parsed = updateStaffRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      if (!req.authContext) {
        return res
          .status(401)
          .json({ error: "Invalid or missing bearer token" });
      }

      const updatedUser = await usersService.updateStaff(
        parsedId.data,
        parsed.data,
        req.authContext,
      );
      return res.json({ data: toUserDto(updatedUser) });
    } catch (err) {
      return handleUserServiceError(err, res, next);
    }
  },
);

hardDeleteUsersRouter.delete(
  "/:id/hard-delete",
  requirePermissions("cms_staff.delete"),
  requireSuperAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsedId = userIdSchema.safeParse(req.params.id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);

      if (!req.authContext) {
        return res
          .status(401)
          .json({ error: "Invalid or missing bearer token" });
      }

      const result = await usersService.hardDelete(
        parsedId.data,
        req.authContext,
      );
      return res.json({ data: result });
    } catch (err) {
      return handleUserServiceError(err, res, next);
    }
  },
);

usersRouter.delete(
  "/:id",
  requirePermissions("cms_staff.delete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsedId = userIdSchema.safeParse(req.params.id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);

      const parsed = removeStaffRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      if (!req.authContext) {
        return res
          .status(401)
          .json({ error: "Invalid or missing bearer token" });
      }

      const removedUser = await usersService.removeStaff(
        parsedId.data,
        parsed.data.reason,
        req.authContext,
      );
      return res.json({ data: toUserDto(removedUser) });
    } catch (err) {
      return handleUserServiceError(err, res, next);
    }
  },
);

usersRouter.put(
  "/:id/roles",
  requirePermissions("cms_staff.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsedId = userIdSchema.safeParse(req.params.id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);

      const parsed = setUserRolesSchema.safeParse(req.body);
      if (!parsed.success) {
        return validationError(res, parsed.error.issues);
      }

      const user = await usersService.findById(parsedId.data);
      if (!user) return res.status(404).json({ error: "User not found" });

      if (!req.authContext) {
        return res
          .status(401)
          .json({ error: "Invalid or missing bearer token" });
      }

      const updatedUser = await usersService.setRoles(
        user,
        parsed.data.roles,
        req.authContext,
      );
      res.json({ data: toUserDto(updatedUser) });
    } catch (err) {
      return handleUserServiceError(err, res, next);
    }
  },
);
