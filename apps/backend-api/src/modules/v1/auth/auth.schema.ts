export {
  acceptStaffInvitationRequestSchema as acceptStaffInvitationSchema,
  forgotPasswordRequestSchema as forgotPasswordSchema,
  googleAuthRequestSchema as googleAuthSchema,
  loginRequestSchema as loginSchema,
  registerRequestSchema as registerSchema,
} from "@repo/shared-schema";

export type {
  AcceptStaffInvitationRequest as AcceptStaffInvitationInput,
  ForgotPasswordRequest as ForgotPasswordInput,
  GoogleAuthRequest as GoogleAuthInput,
  LoginRequest as LoginInput,
  RegisterRequest as RegisterInput,
} from "@repo/shared-schema";
