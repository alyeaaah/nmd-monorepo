import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { SignOptions } from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import type {
  AcceptStaffInvitationInput,
  ForgotPasswordInput,
  GoogleAuthInput,
  LoginInput,
  RegisterInput,
  ResendVerificationInput,
  ResetPasswordInput,
  VerifyEmailInput,
} from "./auth.schema";
import { toAuthUser, type AuthResponse } from "./auth.models";
import { DEFAULT_ROLE_NAME, rolesService } from "../roles/roles.service";
import { env } from "../../../config/env";
import { resolveAuthContextForUserId } from "../../../middlewares/require-auth";
import {
  userAuthInclude,
  userRoles,
  type UserWithAuth,
} from "../rbac/prisma-rbac";
import {
  sendEmailVerification,
  sendPasswordResetEmail,
} from "../notifications/email.service";

const PASSWORD_RESET_TTL_MS = 1000 * 60 * 30;
const EMAIL_VERIFICATION_TTL_MS = 1000 * 60 * 60 * 24;

export class AuthError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

function signToken(user: Pick<UserWithAuth, "id" | "email" | "name">) {
  const options: SignOptions = {
    subject: user.id,
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  };

  return jwt.sign(
    {
      email: user.email,
      name: user.name,
    },
    env.JWT_SECRET,
    options,
  );
}

async function createAuthResponse(
  user: Pick<UserWithAuth, "id" | "email" | "name">,
): Promise<AuthResponse> {
  const context = await resolveAuthContextForUserId(user.id);
  if (!context) {
    throw new AuthError(401, "Invalid user");
  }

  return {
    user: toAuthUser(context.user, context.permissions),
    token: signToken(user),
  };
}

async function ensureUserHasRole(
  user: UserWithAuth,
  roleName = DEFAULT_ROLE_NAME,
) {
  if (userRoles(user).some((role) => role.name === roleName)) {
    return user;
  }

  const role =
    roleName === DEFAULT_ROLE_NAME
      ? await rolesService.getDefaultRole()
      : await rolesService.findByName(roleName);

  if (!role) return user;

  await prisma.userRole.create({
    data: { userId: user.id, roleId: role.id },
  });
  return prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    include: userAuthInclude,
  });
}

async function ensureUserHasStaffProfile(user: UserWithAuth) {
  if (user.staffProfile) {
    return user;
  }

  const now = new Date();
  await prisma.staffProfile.create({
    data: {
      userId: user.id,
      isEnabled: true,
      onboardingState: "waiting",
      invitedAt: now,
      acceptedAt: null,
      disabledAt: null,
    },
  });

  return prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    include: userAuthInclude,
  });
}

function hashOpaqueToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function publicUrl(path: string, token: string, email?: string) {
  const url = new URL(path, env.PUBLIC_SITE_URL);
  url.searchParams.set("token", token);
  if (email) url.searchParams.set("email", email);
  return url.toString();
}

async function issueEmailVerification(user: Pick<UserWithAuth, "id" | "email" | "name">) {
  const verificationToken = crypto.randomBytes(32).toString("hex");
  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerificationTokenHash: hashOpaqueToken(verificationToken),
      emailVerificationExpiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
    },
  });

  await sendEmailVerification({
    to: user.email,
    name: user.name,
    verificationUrl: publicUrl("/auth/verify-email", verificationToken),
  });
}

export const authService = {
  async register(input: RegisterInput) {
    const existing = await prisma.user.findUnique({
      where: { email: input.email },
    });
    if (existing) {
      throw new AuthError(409, "Email already registered");
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const defaultRole = await rolesService.getDefaultRole();
    const created = await prisma.user.create({
      data: {
        email: input.email,
        name: input.name,
        passwordHash,
        authProvider: "credentials",
        roles: { create: { roleId: defaultRole.id } },
      },
      include: userAuthInclude,
    });

    const user = await ensureUserHasStaffProfile(created);

    try {
      await issueEmailVerification(user);
    } catch {
      throw new AuthError(
        503,
        "Account created, but the verification email could not be sent. Please request a new verification email.",
      );
    }

    return { message: "Registration successful. Check your email to verify your account." };
  },

  async login(input: LoginInput): Promise<AuthResponse> {
    let user = await prisma.user.findUnique({
      where: { email: input.email },
      include: userAuthInclude,
    });
    if (!user?.passwordHash) {
      throw new AuthError(401, "Invalid email or password");
    }

    const passwordMatches = await bcrypt.compare(
      input.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new AuthError(401, "Invalid email or password");
    }
    if (!user.emailVerifiedAt) {
      throw new AuthError(403, "Please verify your email before signing in");
    }

    user = await ensureUserHasRole(user);
    user = await ensureUserHasStaffProfile(user);
    return createAuthResponse(user);
  },

  async forgotPassword(input: ForgotPasswordInput) {
    const user = await prisma.user.findUnique({
      where: { email: input.email },
    });
    const response: { message: string; resetToken?: string } = {
      message:
        "If that email is registered, a password reset link will be sent.",
    };

    if (!user) {
      return response;
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetTokenHash: hashOpaqueToken(resetToken),
        passwordResetExpiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
      },
    });

    try {
      await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl: publicUrl("/auth/reset-password", resetToken, user.email),
      });
    } catch {
      throw new AuthError(503, "Password reset email could not be sent. Please try again.");
    }

    return response;
  },

  async resetPassword(input: ResetPasswordInput) {
    const tokenHash = hashOpaqueToken(input.token);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const result = await prisma.user.updateMany({
      where: {
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { gt: new Date() },
      },
      data: {
        passwordHash,
        passwordResetTokenHash: null,
        passwordResetExpiresAt: null,
      },
    });

    if (result.count !== 1) {
      throw new AuthError(400, "Invalid or expired password reset link");
    }

    return { message: "Password updated successfully. You can now sign in." };
  },

  async verifyEmail(input: VerifyEmailInput) {
    const tokenHash = hashOpaqueToken(input.token);
    const result = await prisma.user.updateMany({
      where: {
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpiresAt: { gt: new Date() },
      },
      data: {
        emailVerifiedAt: new Date(),
        emailVerificationTokenHash: null,
        emailVerificationExpiresAt: null,
      },
    });

    if (result.count !== 1) {
      throw new AuthError(400, "Invalid or expired email verification link");
    }

    return { message: "Email verified successfully. You can now sign in." };
  },

  async resendVerification(input: ResendVerificationInput) {
    const response = {
      message: "If the account exists and is not verified, a verification email will be sent.",
    };
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user || user.emailVerifiedAt || user.authProvider === "google") {
      return response;
    }

    try {
      await issueEmailVerification(user);
    } catch {
      throw new AuthError(503, "Verification email could not be sent. Please try again.");
    }
    return response;
  },

  async acceptStaffInvitation(
    input: AcceptStaffInvitationInput,
  ): Promise<AuthResponse> {
    const tokenHash = hashOpaqueToken(input.token);

    const user = await prisma.$transaction(
      async (tx) => {
        const [lockedProfile] = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id"
          FROM "staff_profiles"
          WHERE "invitation_token_hash" = ${tokenHash}
          FOR UPDATE
        `;
        const profile = lockedProfile
          ? await tx.staffProfile.findUnique({
              where: { id: lockedProfile.id },
              include: { user: { include: userAuthInclude } },
            })
          : null;

        if (
          !profile ||
          !profile.user ||
          profile.invitationConsumedAt ||
          !profile.invitationExpiresAt ||
          profile.invitationExpiresAt.getTime() <= Date.now()
        ) {
          throw new AuthError(400, "Invalid or expired invitation");
        }

        if (
          !profile.isEnabled ||
          profile.removedAt ||
          profile.onboardingState !== "waiting"
        ) {
          throw new AuthError(409, "Invitation is no longer available");
        }

        let passwordHash = profile.user.passwordHash;
        if (!passwordHash) {
          if (!input.password) {
            throw new AuthError(
              400,
              "Password is required to accept this invitation",
            );
          }
          passwordHash = await bcrypt.hash(input.password, 12);
        }

        const acceptedAt = new Date();
        await tx.user.update({
          where: { id: profile.userId },
          data: {
            passwordHash,
            emailVerifiedAt: profile.user.emailVerifiedAt ?? new Date(),
          },
        });
        await tx.staffProfile.update({
          where: { id: profile.id },
          data: {
            onboardingState: "active",
            acceptedAt,
            invitationConsumedAt: acceptedAt,
            invitationTokenHash: null,
            invitationExpiresAt: null,
          },
        });
        return tx.user.findUniqueOrThrow({
          where: { id: profile.userId },
          include: userAuthInclude,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return createAuthResponse(user);
  },

  async googleAuth(input: GoogleAuthInput): Promise<AuthResponse> {
    const googleClientId = env.GOOGLE_CLIENT_ID;
    if (!googleClientId) {
      throw new AuthError(500, "GOOGLE_CLIENT_ID is not configured");
    }

    const ticket = await new OAuth2Client(googleClientId).verifyIdToken({
      idToken: input.idToken,
      audience: googleClientId,
    });
    const payload = ticket.getPayload();

    if (!payload?.sub || !payload.email) {
      throw new AuthError(401, "Invalid Google token");
    }

    const email = payload.email.toLowerCase();
    let user =
      (await prisma.user.findFirst({
        where: { googleId: payload.sub },
        include: userAuthInclude,
      })) ??
      (await prisma.user.findUnique({
        where: { email },
        include: userAuthInclude,
      }));

    if (user) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: payload.sub,
          authProvider: user.passwordHash ? user.authProvider : "google",
          avatarUrl: payload.picture ?? user.avatarUrl ?? null,
          emailVerifiedAt: payload.email_verified
            ? (user.emailVerifiedAt ?? new Date())
            : user.emailVerifiedAt,
          emailVerificationTokenHash: payload.email_verified
            ? null
            : user.emailVerificationTokenHash,
          emailVerificationExpiresAt: payload.email_verified
            ? null
            : user.emailVerificationExpiresAt,
        },
        include: userAuthInclude,
      });
    } else {
      const defaultRole = await rolesService.getDefaultRole();
      user = await prisma.user.create({
        data: {
          email,
          name: payload.name ?? email.split("@")[0],
          avatarUrl: payload.picture ?? null,
          authProvider: "google",
          googleId: payload.sub,
          emailVerifiedAt: payload.email_verified ? new Date() : null,
          roles: { create: { roleId: defaultRole.id } },
        },
        include: userAuthInclude,
      });
    }

    user = await ensureUserHasRole(user);
    user = await ensureUserHasStaffProfile(user);
    return createAuthResponse(user);
  },

  async findUserFromToken(token: string) {
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET);
      if (typeof decoded === "string" || !decoded.sub) {
        return null;
      }

      const context = await resolveAuthContextForUserId(String(decoded.sub));
      return context ? toAuthUser(context.user, context.permissions) : null;
    } catch {
      return null;
    }
  },
};
