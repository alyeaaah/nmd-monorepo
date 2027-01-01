"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@repo/ui/button";
import { isRetiredNmdPermission } from "@repo/shared-schema/v1/permissions";
import { Alert } from "antd";
import Link from "next/link";
import Script from "next/script";
import { Eye, EyeOff } from "react-feather";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type {
  AuthUserDto,
  PublicAccountStatus,
  LoginRequest,
  RegisterRequest,
} from "@repo/shared-schema/v1/auth";
import { notifyViewerSessionChanged } from "@/hooks/useViewer";
import { AuthApiClient, AuthApiHooks } from "@/hooks/auth";
import { endpoints as authEndpoints } from "@/hooks/auth/endpoints";
import {
  getAuthErrorMessage,
  getAuthRetryAfterSeconds,
} from "../../(auth)/authErrors";
import { clientEnv } from "@/config/env";
import {
  clearLegacySessionCookies,
  clearSessionHint,
  hasSessionHint,
} from "@repo/ui";
import { dashboardUrlForReturnPath } from "./returnPath";
import { SiteFooter } from "@/components/landing/SiteFooter";

const kicker = "text-caption font-medium uppercase mb-4 tracking-[0.4px]";
const paragraph =
  "m-0 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray";
const loginFormSchema = authEndpoints.LoginApi.parameters[0].schema;
const registerFormSchema = authEndpoints.RegisterApi.parameters[0].schema;

type GoogleCredentialResponse = {
  credential?: string;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              shape?: "rectangular" | "pill" | "circle" | "square";
              size?: "large" | "medium" | "small";
              text?: "continue_with" | "signin_with" | "signup_with";
              theme?: "outline" | "filled_blue" | "filled_black";
              width?: string;
              minWidth?: string;
              locale?: string;
            },
          ) => void;
        };
      };
    };
  }
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const searchParams = useSearchParams();
  const [authReady, setAuthReady] = useState(false);
  useEffect(() => setAuthReady(true), []);
  const {
    control,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginRequest>({
    mode: "onChange",
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });
  const {
    control: registerControl,
    reset: resetRegisterForm,
    handleSubmit: handleRegisterSubmit,
    formState: { errors: registerErrors, isSubmitting: registerIsSubmitting },
  } = useForm<RegisterRequest>({
    mode: "onChange",
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
    },
  });

  const {
    mutateAsync: login,
    isError: loginIsError,
    error: loginError,
    isPending: loginIsPending,
  } = AuthApiHooks.useLogin();
  const {
    mutateAsync: register,
    isError: registerIsError,
    error: registerError,
    isPending: registerIsPending,
  } = AuthApiHooks.useRegister();
  const {
    mutateAsync: googleAuth,
    isError: googleAuthIsError,
    error: googleAuthError,
    isPending: googleAuthIsPending,
  } = AuthApiHooks.useGoogleAuth();
  const {
    mutateAsync: resendVerification,
    isPending: resendVerificationIsPending,
  } = AuthApiHooks.useResendVerification();
  const [showPassword, setShowPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [googleScriptReady, setGoogleScriptReady] = useState(false);
  const [activeTab, setActiveTab] = useState<"login" | "register">(
    searchParams.get("mode") === "register" ? "register" : "login",
  );

  // The sign-in and create-account tabs share this route; keep the tab title
  // specific to what is on screen (TC-WEB-PUB-15).
  useEffect(() => {
    document.title = `${activeTab === "register" ? "Create Account" : "Sign In"} | NMDC Feed`;
  }, [activeTab]);
  const [registerSuccess, setRegisterSuccess] = useState(false);
  const [noStaffAccess, setNoStaffAccess] = useState(false);
  const [reviewStatus, setReviewStatus] = useState<PublicAccountStatus | null>(null);
  const [approvedAccount, setApprovedAccount] = useState<{ name: string; email: string } | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const statusRequest = useRef(0);
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [resendMessage, setResendMessage] = useState("");
  const [resendAvailableAt, setResendAvailableAt] = useState<number | null>(null);
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState(0);
  const next = searchParams.get("next");
  const resetSession = searchParams.get("resetSession");

  const startResendCooldown = useCallback((seconds: number) => {
    const normalizedSeconds = Math.max(0, Math.ceil(seconds));
    setResendCooldownSeconds(normalizedSeconds);
    setResendAvailableAt(
      normalizedSeconds > 0 ? Date.now() + normalizedSeconds * 1000 : null,
    );
  }, []);

  useEffect(() => {
    if (!resendAvailableAt) return;

    const updateCountdown = () => {
      const remaining = Math.max(
        0,
        Math.ceil((resendAvailableAt - Date.now()) / 1000),
      );
      setResendCooldownSeconds(remaining);
      if (remaining === 0) setResendAvailableAt(null);
    };

    updateCountdown();
    const interval = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(interval);
  }, [resendAvailableAt]);

  // The API has already set the HttpOnly session cookie on this origin. The
  // dashboard is served from the same alias (<public-site>/dashboard/*), so it
  // picks the session up without any handoff. DASHBOARD_URL is that alias:
  // only its origin is used, the /dashboard/... path comes from `next`.
  const redirectToDashboard = useCallback(async (user: AuthUserDto) => {
    notifyViewerSessionChanged();
    const requestId = ++statusRequest.current;
    if (!user.permissions.some(code => !isRetiredNmdPermission(code))) {
      setNoStaffAccess(true);
      setReviewStatus(user.publicAccountStatus ?? null);
      setApprovedAccount(null);
      setStatusError(false);
      if (user.publicAccountStatus === "APPROVED") {
        try {
          const { data } = await AuthApiClient.getPublicAccount();
          if (requestId === statusRequest.current) setApprovedAccount(data);
        } catch { if (requestId === statusRequest.current) setStatusError(true); }
      }
      return;
    }
    window.location.replace(
      dashboardUrlForReturnPath(next, clientEnv.DASHBOARD_URL),
    );
  }, [next]);

  const onGoogleCredential = useCallback(
    async (response: GoogleCredentialResponse) => {
      if (!response.credential) return;

      await googleAuth({ idToken: response.credential })
        .then((response) => {
          void redirectToDashboard(response.data.user);
        })
        .catch((error) => {
          console.error("Google authentication failed:", error);
        });
    },
    [googleAuth, redirectToDashboard],
  );

  useEffect(() => {
    let cancelled = false;
    clearLegacySessionCookies();

    const endSession = () =>
      AuthApiClient.logout(undefined)
        .catch(() => undefined)
        .finally(() => { clearSessionHint(); notifyViewerSessionChanged(); });

    if (resetSession) {
      void endSession();
      return;
    }
    if (!hasSessionHint()) return;

    // Only skip the form for a session the API still accepts; a revoked or
    // expired session is cleared server-side (the hint cookie is domain-scoped,
    // so JS alone cannot remove it reliably).
    AuthApiClient.me()
      .then((response) => {
        if (!cancelled) void redirectToDashboard(response.data);
      })
      .catch(() => {
        if (!cancelled) void endSession();
      });

    return () => {
      cancelled = true;
    };
  }, [redirectToDashboard, resetSession]);

  const onSubmit = async (values: LoginRequest) => {
    await login(values)
      .then((response) => {
        reset();
        void redirectToDashboard(response.data.user);
      })
      .catch((error) => {
        console.error("Login failed:", error);
      });
  };

  const onRegisterSubmit = async (values: RegisterRequest) => {
    setRegisterSuccess(false);
    setRegisteredEmail(values.email);
    setResendMessage("");
    await register(values)
      .then((response) => {
        resetRegisterForm();
        setRegisterSuccess(true);
        startResendCooldown(response.data.retryAfterSeconds ?? 60);
      })
      .catch((error) => {
        console.error("Registration failed:", error);
      });
  };

  const onResendVerification = async () => {
    if (!registeredEmail) return;
    try {
      const response = await resendVerification({ email: registeredEmail });
      setResendMessage(response.data.message);
      startResendCooldown(response.data.retryAfterSeconds ?? 60);
    } catch (error) {
      setResendMessage(getAuthErrorMessage(error));
      const retryAfterSeconds = getAuthRetryAfterSeconds(error);
      if (retryAfterSeconds > 0) startResendCooldown(retryAfterSeconds);
    }
  };

  const resendCountdownLabel = `${Math.floor(resendCooldownSeconds / 60)}:${String(
    resendCooldownSeconds % 60,
  ).padStart(2, "0")}`;

  return (
    <div data-auth-ready={authReady} className="min-h-[calc(100vh-64px)] bg-white text-[#0d1b2f]">
      <Script
        src="https://accounts.google.com/gsi/client?hl=en"
        strategy="afterInteractive"
        onLoad={() => setGoogleScriptReady(true)}
      />
      <section className="border-b border-[#e2e8f0] bg-white">
        <div className={`mx-auto grid max-w-[1540px] gap-8 px-6 md:grid-cols-[1.15fr_0.85fr] md:px-16 lg:px-24 ${noStaffAccess ? "py-10" : "py-24"}`}>
          <div>
            <p className={`${kicker} text-[#5f6f80]`}>
              NMDC account
            </p>
            <h1 className="m-0 max-w-[720px] text-heading-2 font-bold text-[#0d1b2f]">
              {noStaffAccess ? "You’re signed in." : "Sign in to your NMDC account."}
            </h1>
          </div>
          <p className="max-w-[570px] self-center text-[16px] font-normal leading-6 tracking-[0.15px] text-[#333333]">
            Read the news without an account. Public registration requires administrator approval and never grants access to the NMDC CMS; only authorized staff can use its modules.
          </p>
        </div>
      </section>

      {noStaffAccess ? (
        <section className="mx-auto max-w-2xl space-y-5 px-6 py-12">
          <Alert type={reviewStatus === "REJECTED" ? "warning" : reviewStatus === "APPROVED" && approvedAccount ? "success" : "info"} showIcon
            message={reviewStatus === "PENDING" ? "Account approval pending" : reviewStatus === "REJECTED" ? "Account not approved" : reviewStatus === "APPROVED" && approvedAccount ? "Account approved" : "Signed in"}
            description={reviewStatus === "PENDING" ? "A human administrator must approve your public account. You can still read the news." : reviewStatus === "REJECTED" ? "Your public account was not approved. You can still read the news and recover your login." : reviewStatus === "APPROVED" && approvedAccount ? "Your public account is active. Your account has no staff dashboard access." : "Your account has no staff dashboard access. Public news is available without a staff account."} />
          {approvedAccount && (
            <section aria-label="Public account details" className="space-y-1 text-body-sm">
              <h2 className="text-heading-5">Your account</h2>
              <p>{approvedAccount.name}</p><p>{approvedAccount.email}</p>
            </section>
          )}
          {statusError && <Alert type="error" showIcon message="Unable to confirm account access. Check status again." />}
          <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" loading={checkingStatus} onClick={async () => {
            setCheckingStatus(true);
            setStatusError(false);
            try { const { data } = await AuthApiClient.me(); await redirectToDashboard(data); }
            catch { setApprovedAccount(null); setStatusError(true); }
            finally { setCheckingStatus(false); }
          }}>Check account status</Button>
          <Link className="font-semibold text-brand-500" href="/news">Read the news</Link>
          <Button type="button" variant="text" size="sm" disabled={checkingStatus} className="!text-body-sm underline" onClick={async () => {
            ++statusRequest.current;
            await AuthApiClient.logout(undefined).catch(() => undefined);
            clearSessionHint();
            notifyViewerSessionChanged();
            setNoStaffAccess(false);
            setApprovedAccount(null);
            setReviewStatus(null);
          }}>Sign out</Button>
          </div>
        </section>
      ) : (
      <section className="mx-auto grid max-w-[1540px] gap-20 px-6 py-20 md:grid-cols-[0.95fr_1.05fr] md:px-16 lg:px-24">
        <div className="max-w-[560px] rounded-lg border border-[#dbe3ec] bg-white p-8 shadow-[0_10px_30px_rgba(13,27,47,0.06)]">
          <div className="mb-8 grid rounded-full bg-[#edf1f5] p-1">
            <div className="grid grid-cols-2">
              <button
                className={`h-12 rounded-full text-body-sm font-inter font-medium transition ${activeTab === "login"
                  ? "bg-[#b92b26] text-white shadow-md"
                  : "text-[#66758a] hover:text-[#b92b26]"
                  }`}
                onClick={() => setActiveTab("login")}
                type="button"
              >
                Sign in
              </button>
              <button
                className={`h-12 rounded-full text-body-sm font-inter font-medium transition ${activeTab === "register"
                  ? "bg-[#b92b26] text-white shadow-md"
                  : "text-[#66758a] hover:text-[#b92b26]"
                  }`}
                onClick={() => setActiveTab("register")}
                type="button"
              >
                Create account
              </button>
            </div>
          </div>

          {activeTab === "login" ? (
            <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
              {loginIsError ? (
                <Alert
                  type="error"
                  showIcon
                  message={getAuthErrorMessage(loginError)}
                />
              ) : null}

              {googleAuthIsError ? (
                <Alert
                  type="error"
                  showIcon
                  message={getAuthErrorMessage(googleAuthError)}
                />
              ) : null}

              <Controller
                name="email"
                control={control}
                render={({ field }) => (
                  <AuthField
                    error={errors.email?.message}
                    label="Email Address"
                    placeholder="you@yourclinic.com"
                    type="email"
                    autoComplete="email"
                    {...field}
                  />
                )}
              />

              <Controller
                name="password"
                control={control}
                render={({ field }) => (
                  <AuthField
                    error={errors.password?.message}
                    label="Password"
                    placeholder="Enter your password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    suffix={
                      <button
                        type="button"
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="grid h-7 w-7 place-items-center rounded-full text-gray-captionGray transition hover:text-[#b92b26]"
                      >
                        {showPassword ? (
                          <EyeOff size={18} />
                        ) : (
                          <Eye size={18} />
                        )}
                      </button>
                    }
                    {...field}
                  />
                )}
              />

              <div className="flex justify-end">
                <Link
                  className="text-body-sm font-inter font-medium text-[#b92b26]"
                  href="/auth/forgot-password"
                >
                  Forgot password?
                </Link>
              </div>

              <button
                className="ds-btn ds-btn-md ds-btn-primary w-full"
                disabled={!authReady || loginIsPending || isSubmitting}
                type="submit"
              >
                {loginIsPending || isSubmitting ? "Signing in..." : "Sign in"}
              </button>

              <div className="flex items-center gap-4 py-2 text-caption font-medium uppercase tracking-[0.4px] text-[#a8b3c1]">
                <span className="h-px flex-1 bg-[#dbe3ec]" />
                or
                <span className="h-px flex-1 bg-[#dbe3ec]" />
              </div>

              <GoogleSignInButton
                disabled={googleAuthIsPending}
                googleScriptReady={googleScriptReady}
                onCredential={onGoogleCredential}

                text="continue_with"
              />
            </form>
          ) : (
            <form
              className="space-y-5"
              onSubmit={handleRegisterSubmit(onRegisterSubmit)}
            >
              {registerSuccess ? (
                <Alert
                  type="success"
                  showIcon
                  message="Please check your email to verify your account"
                  description={<>Verification email sent to {registeredEmail}. Your public account will remain pending until an administrator approves it.</>}
                />
              ) : null}

              {registerIsError ? (
                <Alert
                  type="error"
                  showIcon
                  message={getAuthErrorMessage(registerError)}
                />
              ) : null}

              {registeredEmail ? (
                <div className="grid gap-2 text-body-sm text-gray-captionGray">
                  {resendMessage ? <span>{resendMessage}</span> : null}
                  <button
                    className="w-fit border-0 bg-transparent p-0 font-semibold text-brand-500 disabled:cursor-not-allowed disabled:text-gray-captionGray"
                    disabled={
                      resendVerificationIsPending || resendCooldownSeconds > 0
                    }
                    onClick={() => void onResendVerification()}
                    type="button"
                  >
                    {resendVerificationIsPending
                      ? "Sending verification email..."
                      : resendCooldownSeconds > 0
                        ? `Resend verification email in ${resendCountdownLabel}`
                        : ""}
                  </button>
                </div>
              ) : null}

              {googleAuthIsError ? (
                <Alert
                  type="error"
                  showIcon
                  message={getAuthErrorMessage(googleAuthError)}
                />
              ) : null}

              <Controller
                name="name"
                control={registerControl}
                render={({ field }) => (
                  <AuthField
                    error={registerErrors.name?.message}
                    label="Full Name"
                    placeholder="Your full name"
                    type="text"
                    autoComplete="name"
                    {...field}
                  />
                )}
              />

              <Controller
                name="email"
                control={registerControl}
                render={({ field }) => (
                  <AuthField
                    error={registerErrors.email?.message}
                    label="Email Address"
                    placeholder="you@yourclinic.com"
                    type="email"
                    autoComplete="email"
                    {...field}
                  />
                )}
              />

              <Controller
                name="password"
                control={registerControl}
                render={({ field }) => (
                  <AuthField
                    error={registerErrors.password?.message}
                    label="Password"
                    placeholder="Create a password"
                    type={showRegisterPassword ? "text" : "password"}
                    autoComplete="new-password"
                    suffix={
                      <button
                        type="button"
                        aria-label={
                          showRegisterPassword
                            ? "Hide password"
                            : "Show password"
                        }
                        onClick={() => setShowRegisterPassword((prev) => !prev)}
                        className="grid h-7 w-7 place-items-center rounded-full text-gray-captionGray transition hover:text-[#b92b26]"
                      >
                        {showRegisterPassword ? (
                          <EyeOff size={18} />
                        ) : (
                          <Eye size={18} />
                        )}
                      </button>
                    }
                    {...field}
                  />
                )}
              />

              <p className="!mt-1 text-caption font-normal text-gray-captionGray">
                At least 8 characters with 1 letter and 1 number.
              </p>

              <button
                className="ds-btn ds-btn-md ds-btn-primary w-full"
                disabled={!authReady || registerIsPending || registerIsSubmitting}
                type="submit"
              >
                {registerIsPending || registerIsSubmitting
                  ? "Creating account..."
                  : "Create Account"}
              </button>

              <div className="flex items-center gap-4 py-2 text-caption font-medium uppercase tracking-[0.4px] text-[#a8b3c1]">
                <span className="h-px flex-1 bg-[#dbe3ec]" />
                or
                <span className="h-px flex-1 bg-[#dbe3ec]" />
              </div>

              <GoogleSignInButton
                disabled={googleAuthIsPending}
                googleScriptReady={googleScriptReady}
                onCredential={onGoogleCredential}
                text="continue_with"
              />
            </form>
          )}
        </div>

        <aside className="max-w-[560px] border-t border-[#dbe3ec] pt-7">
          <h2 className="mb-5 flex items-center gap-3 text-heading-7 font-semibold font-manrope text-[#b92b26]">
            <span className="grid h-5 w-5 place-items-center rounded-full border border-[#b92b26] text-[11px]">
              i
            </span>
            How access is granted
          </h2>
          <ol className="space-y-6 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray">
            <li>
              <strong className="font-semibold text-[#b92b26]">
                1. Create an account.
              </strong>{" "}
              This gives you a verified email identity only.
            </li>
            <li>
              <strong className="font-semibold text-[#b92b26]">
                2. Verify your email.
              </strong>{" "}
              Verification confirms your identity, not staff access.
            </li>
            <li>
              <strong className="font-semibold text-[#b92b26]">
                3. Account access requires approval.
              </strong>{" "}
              Public account access requires administrator approval. Staff onboarding uses a separate invitation.
            </li>
          </ol>
          <p className={`${paragraph} mt-8`}>
            Public news remains available to everyone. See our{" "}
            <Link className="font-semibold text-brand-500" href="/privacy-notice">
              privacy notice
            </Link>{" "}
            for how we handle your data.
          </p>
        </aside>
      </section>
      )}
      <SiteFooter />
    </div>
  );
}

type GoogleSignInButtonProps = {
  disabled: boolean;
  googleScriptReady: boolean;
  onCredential: (response: GoogleCredentialResponse) => void;
  text: "continue_with" | "signin_with" | "signup_with";
};

function GoogleSignInButton({
  disabled,
  googleScriptReady,
  onCredential,
  text,
}: GoogleSignInButtonProps) {
  const buttonRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!googleScriptReady || !buttonRef.current || !window.google) return;

    window.google.accounts.id.initialize({
      client_id: clientEnv.GOOGLE_CLIENT_ID,
      callback: onCredential,
    });

    const buttonElement = buttonRef.current;
    const renderButton = () => {
      // GIS accepts 200-400px; the iframe is stretched over the visible
      // button below, so the exact width only matters for the click target.
      const width = Math.min(400, Math.max(200, Math.floor(buttonElement.clientWidth)));
      buttonElement.innerHTML = "";
      window.google?.accounts.id.renderButton(buttonElement, {
        shape: "pill",
        size: "large",
        text,
        theme: "outline",
        width: width + "px",
        // Force English regardless of the browser's language (Figma copy).
        locale: "en",
      });
    };

    renderButton();
    const resizeObserver = new ResizeObserver(renderButton);
    resizeObserver.observe(buttonElement);
    return () => resizeObserver.disconnect();
  }, [googleScriptReady, onCredential, text]);

  if (disabled) {
    return (
      <button
        className="ds-btn ds-btn-md ds-btn-outline w-full"
        disabled
        type="button"
      >
        Continuing with Google...
      </button>
    );
  }

  /*
   * Google's rendered button is fixed at 40px high and can't be restyled, so
   * the visible control is our own 48px design-system button (same size as
   * "Sign in"), and Google's button sits on top of it, transparent and
   * stretched to the same box: clicks and keyboard focus go to Google's
   * iframe, which runs the real Sign in with Google flow.
   */
  return (
    <div className="relative h-12 w-full">
      <div
        aria-hidden="true"
        className={`ds-btn ds-btn-md ds-btn-outline pointer-events-none absolute inset-0 w-full border-[#dbe3ec] text-[#0d1b2f] ${googleScriptReady ? "" : "opacity-50"}`}
      >
        <GoogleLogo />
        Continue with Google
      </div>
      <div className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-full opacity-[0.01] [&_iframe]:!w-full [&_iframe]:!max-w-none">
        <div
          ref={buttonRef}
          className="flex w-full origin-center scale-y-[1.25] justify-center"
        />
      </div>
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg aria-hidden="true" height="18" viewBox="0 0 48 48" width="18">
      <path
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
        fill="#FFC107"
      />
      <path
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
        fill="#FF3D00"
      />
      <path
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
        fill="#4CAF50"
      />
      <path
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
        fill="#1976D2"
      />
    </svg>
  );
}

type AuthFieldProps = {
  autoComplete: string;
  error?: string;
  label: string;
  name: string;
  onBlur: () => void;
  onChange: (value: string) => void;
  placeholder: string;
  suffix?: React.ReactNode;
  type: string;
  value: string;
};

function AuthField({
  autoComplete,
  error,
  label,
  name,
  onBlur,
  onChange,
  placeholder,
  suffix,
  type,
  value,
}: AuthFieldProps) {
  return (
    <label className="block">
      <span className="mb-2 block text-body-sm font-inter font-medium text-[#b92b26]">
        {label}
      </span>
      <div className="relative">
        <input
          autoComplete={autoComplete}
          className={
            "h-12 w-full rounded-lg border border-[#d6e2f2] bg-[#eaf2ff] px-4 text-body-sm font-inter font-medium text-[#26364b] outline-none transition placeholder:text-gray-captionGray placeholder:font-normal focus:border-[#b92b26] focus:ring-2 focus:ring-[#b92b2626] " +
            (suffix ? "pr-11 " : "")
          }
          name={name}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          type={type}
          value={value}
        />
        {suffix ? (
          <span className="absolute inset-y-0 right-2 grid place-items-center">
            {suffix}
          </span>
        ) : null}
      </div>
      {error ? (
        <span className="mt-1 block text-caption font-medium text-[#b92b26]">
          {error}
        </span>
      ) : null}
    </label>
  );
}
