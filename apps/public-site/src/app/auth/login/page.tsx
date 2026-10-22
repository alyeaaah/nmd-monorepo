"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert } from "antd";
import Link from "next/link";
import Script from "next/script";
import { Eye, EyeOff } from "react-feather";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type {
  LoginRequest,
  RegisterRequest,
} from "@repo/shared-schema/v1/auth";
import { AuthApiHooks } from "@/hooks/auth";
import { endpoints as authEndpoints } from "@/hooks/auth/endpoints";
import {
  getAuthErrorMessage,
  getAuthRetryAfterSeconds,
} from "../../(auth)/authErrors";
import { clientEnv } from "@/config/env";
import {
  clearSessionToken,
  encryptSessionHandoff,
  getCookie,
  getSessionToken,
  removeCookie,
  setCookie,
  setSessionToken,
} from "@repo/ui";
import {
  dashboardSessionHandoffUrl,
  sanitizeLocalReturnPath,
} from "./returnPath";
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
  const [registerSuccess, setRegisterSuccess] = useState(false);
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

  const redirectWithSession = useCallback(
    async (token: string, user: unknown, returnPath: string | null) => {
      const session = await encryptSessionHandoff(
        {
          issuedAt: Date.now(),
          next: sanitizeLocalReturnPath(returnPath),
          token,
          user,
        },
        clientEnv.SESSION_HANDOFF_SECRET,
      );
      window.location.replace(
        dashboardSessionHandoffUrl(session, clientEnv.DASHBOARD_URL),
      );
    },
    [],
  );

  const storeAndRedirect = useCallback(
    (token: string, user: unknown) => {
      setSessionToken(token);
      setCookie("auth_user", JSON.stringify(user));
      void redirectWithSession(token, user, next);
    },
    [next, redirectWithSession],
  );

  const onGoogleCredential = useCallback(
    async (response: GoogleCredentialResponse) => {
      if (!response.credential) return;

      await googleAuth({ idToken: response.credential })
        .then((res) => {
          storeAndRedirect(res.data.token, res.data.user);
        })
        .catch((error) => {
          console.error("Google authentication failed:", error);
        });
    },
    [googleAuth, storeAndRedirect],
  );

  useEffect(() => {
    if (resetSession) {
      clearSessionToken();
      removeCookie("auth_user");
      return;
    }
    console.log(resetSession, "resetSession");

    const token = getSessionToken();
    if (token) {
      void redirectWithSession(token, readStoredUser(), next);
    }
    console.log(token, "token");

    if (!token) return;
  }, [next, redirectWithSession, resetSession]);

  const onSubmit = async (values: LoginRequest) => {
    await login(values)
      .then((res) => {
        reset();
        storeAndRedirect(res.data.token, res.data.user);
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
    <div className="min-h-[calc(100vh-64px)] bg-white text-[#0d1b2f]">
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={() => setGoogleScriptReady(true)}
      />
      <section className="border-b border-[#e2e8f0] bg-white">
        <div className="mx-auto grid max-w-[1540px] gap-12 px-6 py-24 md:grid-cols-[1.15fr_0.85fr] md:px-16 lg:px-24">
          <div>
            <p className={`${kicker} text-[#5f6f80]`}>
              Healthcare Professional Area
            </p>
            <h1 className="m-0 max-w-[720px] text-heading-2 font-bold text-[#0d1b2f]">
              Sign in to your Dexa Nigeria account.
            </h1>
          </div>
          <p className="max-w-[570px] self-center text-[16px] font-normal leading-6 tracking-[0.15px] text-[#333333]">
            Accounts are for verified healthcare professionals in Nigeria.
            Creating an account does not grant access to professional product
            information - access is granted only after our team verifies your
            registration.
          </p>
        </div>
      </section>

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
                disabled={loginIsPending || isSubmitting}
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

                text="signin_with"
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
                  description={registeredEmail}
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
                disabled={registerIsPending || registerIsSubmitting}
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
                text="signup_with"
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
                2. Request professional access.
              </strong>{" "}
              Submit your professional title, institution and registration
              number from your account page.
            </li>
            <li>
              <strong className="font-semibold text-[#b92b26]">
                3. Wait for review.
              </strong>{" "}
              Our team reviews every request before any professional product
              information is released.
            </li>
          </ol>
          <p className={`${paragraph} mt-8`}>
            Requests are held pending until reviewed. Pending accounts never see
            professional-only content. See our{" "}
            <Link className="font-semibold text-brand-500" href="/privacy-notice">
              privacy notice
            </Link>{" "}
            for how we handle your data.
          </p>
          <a
            className="mt-8 inline-flex text-body-md font-bold font-[raleway] text-[#b92b26]"
            href="/safety/side-effect"
          >
            Reporting a side effect does not require an account -&gt;
          </a>
        </aside>
      </section>
      <SiteFooter />
    </div>
  );
}

type GoogleSignInButtonProps = {
  disabled: boolean;
  googleScriptReady: boolean;
  onCredential: (response: GoogleCredentialResponse) => void;
  text: "signin_with" | "signup_with";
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
      const width = Math.max(448, Math.floor(buttonElement.clientWidth));
      if (width <= 0) return;
      buttonElement.innerHTML = "";
      window.google?.accounts.id.renderButton(buttonElement, {
        shape: "pill",
        size: "large",
        text,
        theme: "outline",
        width: width + "px",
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

  return (
    <div className="flex min-h-11 w-full justify-center">
      <div ref={buttonRef} className="flex w-full justify-center" />
    </div>
  );
}

function readStoredUser() {
  const storedUser = getCookie("auth_user");
  if (!storedUser) return null;

  try {
    return JSON.parse(storedUser);
  } catch {
    removeCookie("auth_user");
    return null;
  }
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
