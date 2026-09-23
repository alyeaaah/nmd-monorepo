import { Router, type NextFunction, type Request, type Response } from "express";
import { rolesService, toRoleDto } from "./roles.service";
import { createRoleSchema } from "./roles.schema";

export const rolesRouter = Router();

rolesRouter.get("/", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const roles = await rolesService.findAll();
    res.json({ data: roles.map(toRoleDto) });
  } catch (err) {
    next(err);
  }
});

rolesRouter.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
    }

    const existing = await rolesService.findByName(parsed.data.name);
    if (existing) {
      return res.status(409).json({ error: "Role already exists" });
    }

    const role = await rolesService.create(parsed.data);
    res.status(201).json({ data: toRoleDto(role) });
  } catch (err) {
    next(err);
  }
});
