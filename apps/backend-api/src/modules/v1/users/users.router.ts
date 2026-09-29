import { Router, Request, Response, NextFunction } from "express";
import { requirePermissions } from "../../../middlewares/require-auth";
import { toUserDto, UserServiceError, usersService } from "./users.service";
import { createUserSchema, setUserRolesSchema } from "./users.schema";

export const usersRouter = Router();

function handleUserServiceError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof UserServiceError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  return next(err);
}

usersRouter.get("/", requirePermissions("cms_staff.view"), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const users = await usersService.findAll();
    res.json({ data: users.map(toUserDto) });
  } catch (err) {
    next(err);
  }
});

usersRouter.get("/:id", requirePermissions("cms_staff.view"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await usersService.findById(req.params.id);
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ data: toUserDto(user) });
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/", requirePermissions("cms_staff.create"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
    }

    const existing = await usersService.findByEmail(parsed.data.email);
    if (existing) {
      return res.status(409).json({ error: "Email already registered" });
    }

    if (!req.authContext) {
      return res.status(401).json({ error: "Invalid or missing bearer token" });
    }

    const user = await usersService.create(parsed.data, req.authContext);
    res.status(201).json({ data: toUserDto(user) });
  } catch (err) {
    return handleUserServiceError(err, res, next);
  }
});

usersRouter.put("/:id/roles", requirePermissions("cms_staff.update"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = setUserRolesSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
    }

    const user = await usersService.findById(req.params.id);
    if (!user) return res.status(404).json({ error: "User not found" });

    if (!req.authContext) {
      return res.status(401).json({ error: "Invalid or missing bearer token" });
    }

    const updatedUser = await usersService.setRoles(user, parsed.data.roles, req.authContext);
    res.json({ data: toUserDto(updatedUser) });
  } catch (err) {
    return handleUserServiceError(err, res, next);
  }
});
