import type { NextFunction, Request, Response } from "express";
import { readSessionToken, verifySession } from "../modules/v1/auth/session";
import {
  nmdVerificationGatedPermissions,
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
  /** True only for an enabled, active, non-removed staff profile. */
  staffEligible: boolean;
  /** Role grants withheld until the NMD professional access is approved. */
  pendingVerificationPermissions: PermissionCode[];
  HcpVerificationStatus: HcpVerificationStatus | null;
};

export type HcpVerificationStatus = "not_submitted" | "pending" | "verified" | "rejected";

function HcpVerificationStatus(profile?: UserProfileModel | null): HcpVerificationStatus | null {
  if (!profile?.hasHcpProfile) return null;
  const value = profile.verificationStatus;
  return value === "pending" || value === "verified" || value === "rejected"
    ? value
    : "not_submitted";
}

const GATED = new Set<string>(nmdVerificationGatedPermissions);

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

  const staffEligible = hasEligibleStaffProfile(user.profile);
  const activeRoles = userRoles(user).filter((role) => role.isActive);
  // A user whose staff profile is missing, waiting, disabled or removed keeps
  // only NMD-scope grants. Roles that carry any staff-scope permission are
  // dropped entirely so role-name checks (admin/superadmin) fail closed too.
  const effectiveRoles = staffEligible
    ? activeRoles
    : activeRoles.filter((role) =>
        (role.rolePermissions ?? []).every((grant) =>
          isHcpScopePermission(grant.permissionCode),
        ),
      );
  const granted = knownPermissionCodes(
    activeRoles.flatMap(
      (role) =>
        role.rolePermissions?.map((grant) => grant.permissionCode) ?? [],
    ),
  );
  // TODO: If we ever need to support staff-eligible users with NMD-scope grants, we can re-enable this filter. For now, it is simpler to just drop all NMD-scope grants for staff-ineligible users, so they cannot access any staff-only endpoints even if they have a role that carries an NMD-scope grant.
  //.filter((permission) => staffEligible || isHcpScopePermission(permission));


  // NMD content is unlocked by an APPROVED professional-access request, not by
  // the role alone. Eligible staff keep full access (content review).
  const verification = HcpVerificationStatus(user.profile);
  const gateApplies = !staffEligible && verification !== "verified";
  const permissions = gateApplies
    ? granted.filter((permission) => !GATED.has(permission))
    : granted;

  return {
    user,
    roleNames: effectiveRoles.map((role) => role.name).sort(),
    permissions,
    staffEligible,
    pendingVerificationPermissions: gateApplies
      ? granted.filter((permission) => GATED.has(permission))
      : [],
    HcpVerificationStatus: verification,
  };
}

function isHcpScopePermission(permission: string) {
  const [resource] = permission.split(".");
  const entry = (
    permissionCatalogue as Record<string, { parentGroup: string } | undefined>
  )[resource];
  return entry?.parentGroup === "nmd-dashboard";
}

export async function resolveAuthContext(
  req: Request,
): Promise<AuthContext | null> {
  if (req.authContext) return req.authContext;

  const token = readSessionToken(req);
  if (!token) return null;

  const claims = verifySession(token);
  if (!claims) return null;

  const context = await cachedAuthContext(claims.userId, claims.ver);
  if (!context) return null;

  req.authContext = context;
  return req.authContext;
}

/*
 * Per-instance auth-context cache.
 *
 * Resolving a context costs ~5 queries (user, user_roles, roles,
 * role_permissions, user_profiles). A cached entry is reused only while the
 * global authz epoch is unchanged: DB triggers bump it on ANY write to those
 * tables or to users.token_version, so revocations stay immediate across all
 * instances at the cost of one primary-key lookup per request. The TTL bounds
 * time-based changes (user_roles started_at / expired_at windows).
 */
const AUTH_CACHE_TTL_MS = 30_000;
const AUTH_CACHE_MAX_ENTRIES = 5_000;
const authContextCache = new Map<
  string,
  { context: AuthContext; expiresAt: number }
>();

async function currentAuthzEpoch(): Promise<string | null> {
  const rows = await prisma.$queryRaw<{ epoch: bigint }[]>`
    SELECT "epoch" FROM "authz_state" WHERE "id" = 1
  `;
  return rows[0] ? rows[0].epoch.toString() : null;
}

async function cachedAuthContext(
  userId: string,
  tokenVersion: number,
): Promise<AuthContext | null> {
  const epoch = await currentAuthzEpoch();
  const key = epoch === null ? null : `${userId}:${tokenVersion}:${epoch}`;
  const now = Date.now();

  if (key) {
    const hit = authContextCache.get(key);
    if (hit && hit.expiresAt > now) return hit.context;
    if (hit) authContextCache.delete(key);
  }

  const context = await resolveAuthContextForUserId(userId);
  // A bumped token_version (password reset, staff removal, logout-everywhere)
  // revokes every session issued before it.
  if (!context || context.user.tokenVersion !== tokenVersion) return null;

  if (key) {
    if (authContextCache.size >= AUTH_CACHE_MAX_ENTRIES) {
      // Map preserves insertion order: drop the oldest entry.
      const oldest = authContextCache.keys().next().value;
      if (oldest !== undefined) authContextCache.delete(oldest);
    }
    authContextCache.set(key, { context, expiresAt: now + AUTH_CACHE_TTL_MS });
  }
  return context;
}

/** Test hook: forget every cached auth context. */
export function clearAuthContextCache() {
  authContextCache.clear();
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
