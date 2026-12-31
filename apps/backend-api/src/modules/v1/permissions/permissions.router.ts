import { Router, type Request, type Response } from "express";
import { permissionCatalogue, isRetiredNmdPermission } from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";

export const permissionsRouter = Router();

permissionsRouter.get("/", requirePermissions("roles.view"), (_req: Request, res: Response) => {
  const permissions = Object.values(permissionCatalogue).filter(item => item.codes.some(code => !isRetiredNmdPermission(code))).sort(
    (a, b) => a.displayOrder - b.displayOrder
  );

  return res.json({ data: permissions });
});
