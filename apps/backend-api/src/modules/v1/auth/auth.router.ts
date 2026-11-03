import { Router } from "express";
import { authController } from "./auth.controller";
import { authRateLimits } from "../../../middlewares/rate-limit";

export const authRouter = Router();

authRouter.post("/register", authRateLimits.register, authController.register);
authRouter.post("/login", authRateLimits.login, authController.login);
authRouter.post("/forgot-password", authRateLimits.emailSending, authController.forgotPassword);
authRouter.post("/reset-password", authRateLimits.tokenRedemption, authController.resetPassword);
authRouter.post(
  "/reset-password/validate",
  authRateLimits.tokenRedemption,
  authController.validateResetToken,
);
authRouter.post("/verify-email", authRateLimits.tokenRedemption, authController.verifyEmail);
authRouter.post(
  "/resend-verification",
  authRateLimits.emailSending,
  authController.resendVerification,
);
authRouter.post(
  "/staff-invitations/accept",
  authRateLimits.tokenRedemption,
  authController.acceptStaffInvitation,
);
authRouter.post(
  "/staff-invitations/validate",
  authRateLimits.tokenRedemption,
  authController.validateStaffInvitation,
);
authRouter.post("/google-auth", authRateLimits.googleAuth, authController.googleAuth);
authRouter.post("/logout", authController.logout);
authRouter.get("/me", authController.me);
