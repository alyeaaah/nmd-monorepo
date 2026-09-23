import { Router, Request, Response, NextFunction } from "express";
import { toUserDto, usersService } from "./users.service";
import { createUserSchema, setUserRolesSchema } from "./users.schema";

export const usersRouter = Router();

usersRouter.get("/", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const users = await usersService.findAll();
    res.json({ data: users.map(toUserDto) });
  } catch (err) {
    next(err);
  }
});

usersRouter.get("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await usersService.findById(req.params.id);
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ data: toUserDto(user) });
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
    }

    const existing = await usersService.findByEmail(parsed.data.email);
    if (existing) {
      return res.status(409).json({ error: "Email already registered" });
    }

    const user = await usersService.create(parsed.data);
    res.status(201).json({ data: toUserDto(user) });
  } catch (err) {
    if (err instanceof Error && err.message === "One or more roles do not exist") {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
});

usersRouter.put("/:id/roles", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = setUserRolesSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
    }

    const user = await usersService.findById(req.params.id);
    if (!user) return res.status(404).json({ error: "User not found" });

    const updatedUser = await usersService.setRoles(user, parsed.data.roles);
    res.json({ data: toUserDto(updatedUser) });
  } catch (err) {
    if (err instanceof Error && err.message === "One or more roles do not exist") {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
});
