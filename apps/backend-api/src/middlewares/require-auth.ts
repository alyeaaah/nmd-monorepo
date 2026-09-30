import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { AppDataSource } from "../config/data-source";
import { env } from "../config/env";
import type { StaffProfile } from "../entities/StaffProfile";
import { User } from "../entities/User";
import { permissionCodeSchema, type PermissionCode } from "@repo/shared-schema";

export type AuthContext = {
  user: User;
  roleNames: string[];
  permissions: PermissionCode[];
};

declare global {
  namespace Express {
    interface Request {
      authContext?: AuthContext;
    }
  }
}

const userRepository = () => AppDataSource.getRepository(User);

function hasEligibleStaffProfile(profile?: StaffProfile | null) {
  return (
    !!profile &&
    profile.isEnabled &&
    profile.onboardingState === "active" &&
    !profile.removedAt
  );
}

function bearerToken(req: Request) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length);
}

function permissionRequirements(permissions: PermissionCode[]) {
  const requirements = new Set<PermissionCode>();

  for (const permission of permissions) {
    requirements.add(permission);

    const [resource, action] = permission.split(".");
    if (action !== "view") {
      requirements.add(`${resource}.view` as PermissionCode);
    }
  }

  return [...requirements];
}

function knownPermissionCodes(permissions: string[]) {
  const knownPermissions = new Set<PermissionCode>();

  for (const permission of permissions) {
    const parsed = permissionCodeSchema.safeParse(permission);
    if (parsed.success) {
      knownPermissions.add(parsed.data);
    }
  }

  return [...knownPermissions]
    .filter((permission) => {
      const [resource, action] = permission.split(".");
      return (
        action === "view" ||
        knownPermissions.has(`${resource}.view` as PermissionCode)
      );
    })
    .sort();
}

export async function resolveAuthContextForUserId(
  userId: string,
): Promise<AuthContext | null> {
  const user = await userRepository().findOne({
    where: { id: userId },
    relations: { roles: { rolePermissions: true }, staffProfile: true },
  });
  if (!user) return null;

  const eligibleForStaffGrants = hasEligibleStaffProfile(user.staffProfile);
  const activeRoles = eligibleForStaffGrants
    ? (user.roles?.filter((role) => role.isActive) ?? [])
    : [];
  const permissions = knownPermissionCodes(
    activeRoles.flatMap(
      (role) =>
        role.rolePermissions?.map((grant) => grant.permissionCode) ?? [],
    ),
  );

  return {
    user,
    roleNames: activeRoles.map((role) => role.name).sort(),
    permissions,
  };
}

export async function resolveAuthContext(
  req: Request,
): Promise<AuthContext | null> {
  if (req.authContext) return req.authContext;

  const token = bearerToken(req);
  if (!token) return null;

  let subject: string;
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (typeof decoded === "string" || !decoded.sub) return null;
    subject = String(decoded.sub);
  } catch {
    return null;
  }

  const context = await resolveAuthContextForUserId(subject);
  if (!context) return null;

  req.authContext = context;
  return req.authContext;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const context = await resolveAuthContext(req);
    if (!context)
      return res.status(401).json({ error: "Invalid or missing bearer token" });

    return next();
  } catch (err) {
    return next(err);
  }
}

export function requirePermissions(...permissions: PermissionCode[]) {
  const requiredPermissions = permissionRequirements(permissions);

  return async function permissionsMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const context = await resolveAuthContext(req);
      if (!context)
        return res
          .status(401)
          .json({ error: "Invalid or missing bearer token" });

      const grantedPermissions = new Set(context.permissions);
      const hasAllPermissions = requiredPermissions.every((permission) =>
        grantedPermissions.has(permission),
      );

      if (!hasAllPermissions) {
        return res.status(403).json({ error: "Insufficient permissions" });
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}
