import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import {
  permissionCatalogue,
  permissionCodeSchema,
  type PermissionCode,
} from "@repo/shared-schema";
import { prisma } from "../config/prisma";
import {
  type UserProfileModel,
  type UserWithAuth,
  userAuthInclude,
  userRoles,
} from "../modules/v1/rbac/prisma-rbac";

export type AuthContext = {
  user: UserWithAuth;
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

function hasEligibleStaffProfile(profile?: UserProfileModel | null) {
  return (
    !!profile &&
    profile.hasStaffProfile &&
    profile.isEnabled === true &&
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
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: userAuthInclude,
  });
  if (!user) return null;

  // const eligibleForStaffGrants = hasEligibleStaffProfile(user.profile);
  const activeRoles = userRoles(user).filter((role) => role.isActive);
  const permissions = knownPermissionCodes(
    activeRoles.flatMap(
      (role) =>
        role.rolePermissions?.map((grant) => grant.permissionCode) ?? [],
    ),
  );
  // Staff eligibility filtering is disabled; retain permissions granted by active roles.
  /* .filter((permission) => {
    const [resource] = permission.split(".") as [
      keyof typeof permissionCatalogue,
    ];
    console.log(permissionCatalogue,'ress', resource, permission, permissionCatalogue[resource].parentGroup);

    return (
      permissionCatalogue[resource].parentGroup === "hcp-dashboard" ||
      eligibleForStaffGrants
    );
  }); */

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

export function requireAnyPermissions(...permissions: PermissionCode[]) {
  const alternatives = permissions.map((permission) =>
    permissionRequirements([permission]),
  );

  return async function anyPermissionMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const context = await resolveAuthContext(req);
      if (!context) {
        return res
          .status(401)
          .json({ error: "Invalid or missing bearer token" });
      }

      const grantedPermissions = new Set(context.permissions);
      const hasAlternative = alternatives.some((required) =>
        required.every((permission) => grantedPermissions.has(permission)),
      );
      if (!hasAlternative) {
        return res.status(403).json({ error: "Insufficient permissions" });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
