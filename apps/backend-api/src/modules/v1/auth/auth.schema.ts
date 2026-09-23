export {
  forgotPasswordRequestSchema as forgotPasswordSchema,
  googleAuthRequestSchema as googleAuthSchema,
  loginRequestSchema as loginSchema,
  registerRequestSchema as registerSchema
} from "@repo/shared-schema";

export type {
  ForgotPasswordRequest as ForgotPasswordInput,
  GoogleAuthRequest as GoogleAuthInput,
  LoginRequest as LoginInput,
  RegisterRequest as RegisterInput
} from "@repo/shared-schema";
