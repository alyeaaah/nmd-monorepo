export {
  acceptStaffInvitationRequestSchema as acceptStaffInvitationSchema,
  forgotPasswordRequestSchema as forgotPasswordSchema,
  googleAuthRequestSchema as googleAuthSchema,
  loginRequestSchema as loginSchema,
  registerRequestSchema as registerSchema,
  resendVerificationRequestSchema as resendVerificationSchema,
  resetPasswordRequestSchema as resetPasswordSchema,
  validateResetTokenRequestSchema as validateResetTokenSchema,
  validateStaffInvitationRequestSchema as validateStaffInvitationSchema,
  verifyEmailRequestSchema as verifyEmailSchema,
} from "@repo/shared-schema";

export type {
  AcceptStaffInvitationRequest as AcceptStaffInvitationInput,
  ForgotPasswordRequest as ForgotPasswordInput,
  GoogleAuthRequest as GoogleAuthInput,
  LoginRequest as LoginInput,
  RegisterRequest as RegisterInput,
  ResendVerificationRequest as ResendVerificationInput,
  ResetPasswordRequest as ResetPasswordInput,
  ValidateResetTokenRequest as ValidateResetTokenInput,
  ValidateStaffInvitationRequest as ValidateStaffInvitationInput,
  VerifyEmailRequest as VerifyEmailInput,
} from "@repo/shared-schema";
