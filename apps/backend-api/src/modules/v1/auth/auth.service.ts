import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { SignOptions } from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import { AppDataSource } from "../../../config/data-source";
import { User } from "../../../entities/User";
import type {
  ForgotPasswordInput,
  GoogleAuthInput,
  LoginInput,
  RegisterInput,
} from "./auth.schema";
import { toAuthUser, type AuthResponse } from "./auth.models";
import { rolesService } from "../roles/roles.service";
import { env } from "../../../config/env";
import { resolveAuthContextForUserId } from "../../../middlewares/require-auth";

const PASSWORD_RESET_TTL_MS = 1000 * 60 * 30;

const userRepository = () => AppDataSource.getRepository(User);

export class AuthError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

function signToken(user: User) {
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

async function createAuthResponse(user: User): Promise<AuthResponse> {
  const context = await resolveAuthContextForUserId(user.id);
  if (!context) {
    throw new AuthError(401, "Invalid user");
  }

  return {
    user: toAuthUser(context.user, context.permissions),
    token: signToken(user),
  };
}

async function ensureUserHasRole(user: User, roleName = "user") {
  if (user.roles?.some((role) => role.name === roleName)) {
    return user;
  }

  const role =
    roleName === "user"
      ? await rolesService.getDefaultRole()
      : await rolesService.findByName(roleName);

  if (!role) return user;

  user.roles = [...(user.roles ?? []), role];
  return userRepository().save(user);
}

function hashResetToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export const authService = {
  async register(input: RegisterInput): Promise<AuthResponse> {
    const existing = await userRepository().findOne({
      where: { email: input.email },
    });
    if (existing) {
      throw new AuthError(409, "Email already registered");
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const defaultRole = await rolesService.getDefaultRole();
    const user = userRepository().create({
      email: input.email,
      name: input.name,
      passwordHash,
      authProvider: "credentials",
      roles: [defaultRole],
    });

    return createAuthResponse(await userRepository().save(user));
  },

  async login(input: LoginInput): Promise<AuthResponse> {
    let user = await userRepository().findOne({
      where: { email: input.email },
      relations: { roles: { rolePermissions: true } },
    });
    if (!user?.passwordHash) {
      throw new AuthError(401, "1Invalid email or password");
    }

    const passwordMatches = await bcrypt.compare(
      input.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new AuthError(401, "Invalid email or password");
    }

    user = await ensureUserHasRole(user);
    return createAuthResponse(user);
  },

  async forgotPassword(input: ForgotPasswordInput) {
    const user = await userRepository().findOne({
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
    user.passwordResetTokenHash = hashResetToken(resetToken);
    user.passwordResetExpiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
    await userRepository().save(user);

    // There is no mailer module yet; expose this only in non-production for local testing.
    if (env.NODE_ENV !== "production") {
      response.resetToken = resetToken;
    }

    return response;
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
      (await userRepository().findOne({
        where: { googleId: payload.sub },
        relations: { roles: { rolePermissions: true } },
      })) ??
      (await userRepository().findOne({
        where: { email },
        relations: { roles: { rolePermissions: true } },
      }));

    if (user) {
      user.googleId = payload.sub;
      user.authProvider = user.passwordHash ? user.authProvider : "google";
      user.avatarUrl = payload.picture ?? user.avatarUrl ?? null;
      user.emailVerifiedAt = payload.email_verified
        ? (user.emailVerifiedAt ?? new Date())
        : user.emailVerifiedAt;
    } else {
      user = userRepository().create({
        email,
        name: payload.name ?? email.split("@")[0],
        avatarUrl: payload.picture ?? null,
        authProvider: "google",
        googleId: payload.sub,
        emailVerifiedAt: payload.email_verified ? new Date() : null,
        roles: [await rolesService.getDefaultRole()],
      });
    }

    return createAuthResponse(
      await ensureUserHasRole(await userRepository().save(user)),
    );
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
