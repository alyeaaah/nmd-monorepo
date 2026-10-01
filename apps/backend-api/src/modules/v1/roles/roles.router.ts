import { Router, type NextFunction, type Request, type Response } from "express";
import { requirePermissions } from "../../../middlewares/require-auth";
import { rolesService, RoleServiceError, toRoleDto } from "./roles.service";
import { createRoleSchema, roleListQuerySchema, updateRoleSchema } from "./roles.schema";

export const rolesRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function handleRoleError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof RoleServiceError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  return next(err);
}

rolesRouter.get("/", requirePermissions("roles.view"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = roleListQuerySchema.safeParse(req.query);
    if (!parsed.success) return validationError(res, parsed.error.issues);

    const { roles, total } = await rolesService.findPage(parsed.data);
    return res.json({
      data: roles.map(toRoleDto),
      meta: {
        page: parsed.data.page,
        pageSize: parsed.data.pageSize,
        total
      }
    });
  } catch (err) {
    return next(err);
  }
});

rolesRouter.get("/:id", requirePermissions("roles.view"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const role = await rolesService.findById(req.params.id);
    if (!role) return res.status(404).json({ error: "Role not found" });

    return res.json({ data: toRoleDto(role) });
  } catch (err) {
    return next(err);
  }
});

rolesRouter.post("/", requirePermissions("roles.create"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createRoleSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);

    const role = await rolesService.create(parsed.data, req.authContext?.permissions ?? []);
    return res.status(201).json({ data: toRoleDto(role) });
  } catch (err) {
    return handleRoleError(err, res, next);
  }
});

rolesRouter.patch("/:id", requirePermissions("roles.update"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = updateRoleSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);

    const role = await rolesService.update(
      req.params.id,
      parsed.data,
      req.authContext?.permissions ?? []
    );
    return res.json({ data: toRoleDto(role) });
  } catch (err) {
    return handleRoleError(err, res, next);
  }
});

rolesRouter.delete("/:id", requirePermissions("roles.delete"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const role = await rolesService.delete(req.params.id, req.authContext?.permissions ?? []);
    return res.json({ data: toRoleDto(role) });
  } catch (err) {
    return handleRoleError(err, res, next);
  }
});
