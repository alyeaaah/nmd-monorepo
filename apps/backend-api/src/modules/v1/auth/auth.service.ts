import { runInTransaction } from "../../../config/transaction";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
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
  ValidateResetTokenInput,
  ValidateStaffInvitationInput,
  VerifyEmailInput,
} from "./auth.schema";
import { toAuthUser, type AuthSession } from "./auth.models";
import { signSession, verifySession } from "./session";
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
const EMAIL_VERIFICATION_RESEND_COOLDOWNS_SECONDS = [60, 120, 30 * 60] as const;

export class AuthError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

async function createUserWithDefaultRole(data: Prisma.UserCreateInput) {
  const defaultRole = await rolesService.getDefaultRole();
  return prisma.user.create({
    data: {
      ...data,
      roles: { create: { roleId: defaultRole.id } },
    },
    include: userAuthInclude,
  });
}

async function createAuthResponse(
  user: Pick<UserWithAuth, "id">,
): Promise<AuthSession> {
  const context = await resolveAuthContextForUserId(user.id);
  if (!context) {
    throw new AuthError(401, "Invalid user");
  }

  return {
    user: toAuthUser(context.user, context.permissions, context),
    token: signSession(context.user, true),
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

  await prisma.userRole.upsert({
    where: {
      userId_roleId: { userId: user.id, roleId: role.id },
    },
    create: { userId: user.id, roleId: role.id },
    update: {
      startedAt: new Date(),
      expiredAt: null,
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

function verificationResendCooldownSeconds(sentCount: number) {
  return EMAIL_VERIFICATION_RESEND_COOLDOWNS_SECONDS[
    Math.min(sentCount, EMAIL_VERIFICATION_RESEND_COOLDOWNS_SECONDS.length - 1)
  ];
}

function remainingCooldownSeconds(availableAt: Date | null) {
  if (!availableAt) return 0;
  return Math.max(0, Math.ceil((availableAt.getTime() - Date.now()) / 1000));
}

async function issueEmailVerification(
  user: Pick<
    UserWithAuth,
    | "id"
    | "email"
    | "name"
    | "emailVerificationTokenHash"
    | "emailVerificationExpiresAt"
    | "emailVerificationResendCount"
    | "emailVerificationResendAvailableAt"
  >,
) {
  const verificationToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashOpaqueToken(verificationToken);
  const retryAfterSeconds = verificationResendCooldownSeconds(
    user.emailVerificationResendCount,
  );
  const resendAvailableAt = new Date(Date.now() + retryAfterSeconds * 1000);
  const reserved = await prisma.user.updateMany({
    where: {
      id: user.id,
      emailVerifiedAt: null,
      emailVerificationResendCount: user.emailVerificationResendCount,
      OR: [
        { emailVerificationResendAvailableAt: null },
        { emailVerificationResendAvailableAt: { lte: new Date() } },
      ],
    },
    data: {
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
      emailVerificationResendCount: { increment: 1 },
      emailVerificationResendAvailableAt: resendAvailableAt,
    },
  });

  if (reserved.count !== 1) {
    const current = await prisma.user.findUnique({ where: { id: user.id } });
    const remaining = remainingCooldownSeconds(
      current?.emailVerificationResendAvailableAt ?? null,
    );
    throw new AuthError(
      429,
      `Please wait ${remaining || 1} seconds before requesting another verification email.`,
      remaining || 1,
    );
  }

  try {
    await sendEmailVerification({
      to: user.email,
      name: user.name,
      verificationUrl: publicUrl("/auth/verify-email", verificationToken),
    });
  } catch (error) {
    await prisma.user.updateMany({
      where: { id: user.id, emailVerificationTokenHash: tokenHash },
      data: {
        emailVerificationTokenHash: user.emailVerificationTokenHash,
        emailVerificationExpiresAt: user.emailVerificationExpiresAt,
        emailVerificationResendCount: user.emailVerificationResendCount,
        emailVerificationResendAvailableAt:
          user.emailVerificationResendAvailableAt,
      },
    });
    throw error;
  }

  return retryAfterSeconds;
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
    const created = await createUserWithDefaultRole({
      email: input.email,
      name: input.name,
      passwordHash,
      authProvider: "credentials",
    });

    const user = created;

    try {
      const retryAfterSeconds = await issueEmailVerification(user);
      return {
        message: "Registration successful. Check your email to verify your account.",
        retryAfterSeconds,
      };
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError(
        503,
        "Account created, but the verification email could not be sent. Please request a new verification email.",
      );
    }
  },

  async login(input: LoginInput): Promise<AuthSession> {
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
    return createAuthResponse(user);
  },

  async forgotPassword(input: ForgotPasswordInput) {
    const user = await prisma.user.findUnique({
      where: { email: input.email },
    });
    const response: { message: string; resetToken?: string } = {
      message:
        // Same answer for unknown emails, so the form can't reveal accounts.
        "Please check your email. If that email is registered, we've sent a password reset link.",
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
        // Revoke every session issued with the old password.
        tokenVersion: { increment: 1 },
      },
    });

    if (result.count !== 1) {
      throw new AuthError(400, "Invalid or expired password reset link");
    }

    return { message: "Password updated successfully. You can now sign in." };
  },

  /**
   * Read-only pre-check so the reset page can reject a dead link before the
   * user types a new password. Reveals nothing about the account; the token
   * is a 256-bit opaque value so this is not an enumeration vector, and the
   * route shares the tokenRedemption rate limit with /reset-password.
   */
  async validateResetToken(input: ValidateResetTokenInput) {
    const user = await prisma.user.findFirst({
      where: {
        passwordResetTokenHash: hashOpaqueToken(input.token),
        passwordResetExpiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    return { valid: Boolean(user) };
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
        emailVerificationResendCount: 0,
        emailVerificationResendAvailableAt: null,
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
      retryAfterSeconds: 60,
    };
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user || user.emailVerifiedAt || user.authProvider === "google") {
      return response;
    }

    try {
      response.retryAfterSeconds = await issueEmailVerification(user);
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError(503, "Verification email could not be sent. Please try again.");
    }
    return response;
  },

  /**
   * Read-only pre-check for the invitation page, using the same conditions
   * acceptStaffInvitation enforces. The email is only returned to whoever
   * holds the (256-bit, single-use) token, which is the invitee.
   */
  async validateStaffInvitation(input: ValidateStaffInvitationInput) {
    const profile = await prisma.userProfile.findFirst({
      where: {
        invitationTokenHash: hashOpaqueToken(input.token),
        hasStaffProfile: true,
        invitationConsumedAt: null,
        invitationExpiresAt: { gt: new Date() },
        isEnabled: true,
        removedAt: null,
        onboardingState: "waiting",
      },
      select: { user: { select: { email: true, passwordHash: true } } },
    });
    if (!profile?.user) {
      return { valid: false, email: null, requiresPassword: false };
    }
    return {
      valid: true,
      email: profile.user.email,
      requiresPassword: !profile.user.passwordHash,
    };
  },

  async acceptStaffInvitation(
    input: AcceptStaffInvitationInput,
  ): Promise<AuthSession> {
    const tokenHash = hashOpaqueToken(input.token);

    const user = await runInTransaction(
      async (tx) => {
        const [lockedProfile] = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id"
          FROM "user_profiles"
          WHERE "invitation_token_hash" = ${tokenHash}
            AND "has_staff_profile" = TRUE
          FOR UPDATE
        `;
        const profile = lockedProfile
          ? await tx.userProfile.findUnique({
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
        await tx.userProfile.update({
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

  async googleAuth(input: GoogleAuthInput): Promise<AuthSession> {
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
    // Only a Google-verified address proves ownership of the email. Without
    // this, any Google account claiming an address could take over the local
    // account registered with it.
    if (payload.email_verified !== true) {
      throw new AuthError(401, "Google account email is not verified");
    }

    const email = payload.email.toLowerCase();
    const linkedByGoogleId = await prisma.user.findFirst({
      where: { googleId: payload.sub },
      include: userAuthInclude,
    });
    let user =
      linkedByGoogleId ??
      (await prisma.user.findUnique({
        where: { email },
        include: userAuthInclude,
      }));

    if (user) {
      if (!linkedByGoogleId && user.googleId && user.googleId !== payload.sub) {
        throw new AuthError(
          409,
          "This email is already linked to a different Google account",
        );
      }

      // Pre-account-takeover guard: a password set on an account whose email
      // was never verified was not proven to belong to the mailbox owner, so
      // it must not survive the first verified (Google) sign-in.
      const discardUnprovenPassword = !user.emailVerifiedAt;

      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: payload.sub,
          avatarUrl: payload.picture ?? user.avatarUrl ?? null,
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
          emailVerificationTokenHash: null,
          emailVerificationExpiresAt: null,
          emailVerificationResendCount: 0,
          emailVerificationResendAvailableAt: null,
          ...(discardUnprovenPassword
            ? {
                passwordHash: null,
                authProvider: "google",
                passwordResetTokenHash: null,
                passwordResetExpiresAt: null,
              }
            : {
                authProvider: user.passwordHash ? user.authProvider : "google",
              }),
        },
        include: userAuthInclude,
      });
    } else {
      user = await createUserWithDefaultRole({
        email,
        name: payload.name ?? email.split("@")[0],
        avatarUrl: payload.picture ?? null,
        authProvider: "google",
        googleId: payload.sub,
        emailVerifiedAt: new Date(),
      });
    }

    user = await ensureUserHasRole(user);
    return createAuthResponse(user);
  },

  async findUserFromToken(token: string) {
    const claims = verifySession(token);
    if (!claims) return null;

    const context = await resolveAuthContextForUserId(claims.userId);
    if (!context || context.user.tokenVersion !== claims.ver) return null;
    return toAuthUser(context.user, context.permissions, context);
  },
};
