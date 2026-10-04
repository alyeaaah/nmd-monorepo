"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert } from "antd";
import Link from "next/link";
import { Eye, EyeOff } from "react-feather";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { loginRequestSchema, type LoginRequest } from "@repo/shared-schema/v1/auth";
import { AuthApiHooks } from "@/hooks/auth";
import { getAuthErrorMessage } from "../../(auth)/authErrors";
import { clientEnv } from "@/config/env";
import {
  clearSessionToken,
  encryptSessionHandoff,
  getCookie,
  getSessionToken,
  removeCookie,
  setCookie,
  setSessionToken
} from "@repo/ui";
import { dashboardSessionHandoffUrl, sanitizeLocalReturnPath } from "./returnPath";
import { SiteFooter } from "@/components/landing/SiteFooter";

const kicker = "text-caption font-medium uppercase mb-4 tracking-[0.4px]";
const paragraph = "m-0 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray";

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
    formState: { errors, isSubmitting }
  } = useForm<LoginRequest>({
    resolver: zodResolver(loginRequestSchema),
    defaultValues: {
      email: "",
      password: ""
    }
  });

  const { mutateAsync: login, isError: loginIsError, error: loginError, isPending: loginIsPending } = AuthApiHooks.useLogin();
  const [showPassword, setShowPassword] = useState(false);
  const next = searchParams.get("next");
  const resetSession = searchParams.get("resetSession");

  const redirectWithSession = useCallback(async (token: string, user: unknown, returnPath: string | null) => {
    const session = await encryptSessionHandoff(
      {
        issuedAt: Date.now(),
        next: sanitizeLocalReturnPath(returnPath),
        token,
        user
      },
      clientEnv.SESSION_HANDOFF_SECRET
    );
    window.location.replace(dashboardSessionHandoffUrl(session, clientEnv.DASHBOARD_URL));
  }, []);

  useEffect(() => {
    if (resetSession) {
      clearSessionToken();
      removeCookie("auth_user");
      return;
    }

    const token = getSessionToken();
    if (!token) return;

    void redirectWithSession(token, readStoredUser(), next);
  }, [next, redirectWithSession, resetSession]);

  const onSubmit = async (values: LoginRequest) => {
    await login(values).then((res) => {
      setSessionToken(res.data.token);
      setCookie("auth_user", JSON.stringify(res.data.user));
      reset();
      void redirectWithSession(res.data.token, res.data.user, next);
    }).catch((error) => {
      console.error("Login failed:", error);
    });
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-white text-[#0d1b2f]">
      <section className="border-b border-[#e2e8f0] bg-white">
        <div className="mx-auto grid max-w-[1540px] gap-12 px-6 py-24 md:grid-cols-[1.15fr_0.85fr] md:px-16 lg:px-24">
          <div>
            <p className={`${kicker} text-[#5f6f80]`}>Healthcare Professional Area</p>
            <h1 className="m-0 max-w-[720px] text-heading-2 font-bold text-[#0d1b2f]">
              Sign in to your Dexa Nigeria account.
            </h1>
          </div>
          <p className="max-w-[570px] self-center text-[16px] font-normal leading-6 tracking-[0.15px] text-[#333333]">
            Accounts are for verified healthcare professionals in Nigeria. Creating an account does not grant access to
            professional product information - access is granted only after our team verifies your registration.
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1540px] gap-20 px-6 py-20 md:grid-cols-[0.95fr_1.05fr] md:px-16 lg:px-24">
        <div className="max-w-[560px] rounded-lg border border-[#dbe3ec] bg-white p-8 shadow-[0_10px_30px_rgba(13,27,47,0.06)]">
          <div className="mb-8 grid rounded-full bg-[#edf1f5] p-1">
            <div className="grid grid-cols-2">
              <button className="h-12 rounded-full bg-[#b92b26] text-body-sm font-inter font-medium text-white shadow-md" type="button">
                Sign in
              </button>
              <Link
                className="inline-flex h-12 items-center justify-center rounded-full text-body-sm font-inter font-medium text-[#66758a] transition hover:text-[#b92b26]"
                href={`/auth/register${next ? `?next=${encodeURIComponent(next)}` : ""}`}
              >
                Create account
              </Link>
            </div>
          </div>

          <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
            {loginIsError ? (
              <Alert type="error" showIcon message={getAuthErrorMessage(loginError)} />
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
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="grid h-7 w-7 place-items-center rounded-full text-gray-captionGray transition hover:text-[#b92b26]"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  }
                  {...field}
                />
              )}
            />

            <div className="flex justify-end">
              <Link className="text-body-sm font-inter font-medium text-[#b92b26]" href="/auth/forgot-password">
                Forgot password?
              </Link>
            </div>

            <button className="ds-btn ds-btn-md ds-btn-primary w-full" disabled={loginIsPending || isSubmitting} type="submit">
              {loginIsPending || isSubmitting ? "Signing in..." : "Sign in"}
            </button>

            <div className="flex items-center gap-4 py-2 text-caption font-medium uppercase tracking-[0.4px] text-[#a8b3c1]">
              <span className="h-px flex-1 bg-[#dbe3ec]" />
              or
              <span className="h-px flex-1 bg-[#dbe3ec]" />
            </div>

            <button className="ds-btn ds-btn-md ds-btn-outline w-full" type="button">
              Continue with Google
            </button>
          </form>
        </div>

        <aside className="max-w-[560px] border-t border-[#dbe3ec] pt-7">
          <h2 className="mb-5 flex items-center gap-3 text-heading-7 font-semibold font-manrope text-[#b92b26]">
            <span className="grid h-5 w-5 place-items-center rounded-full border border-[#b92b26] text-[11px]">i</span>
            How access is granted
          </h2>
          <ol className="space-y-6 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray">
            <li>
              <strong className="font-semibold text-[#b92b26]">1. Create an account.</strong> This gives you a verified email identity
              only.
            </li>
            <li>
              <strong className="font-semibold text-[#b92b26]">2. Request professional access.</strong> Submit your professional title,
              institution and registration number from your account page.
            </li>
            <li>
              <strong className="font-semibold text-[#b92b26]">3. Wait for review.</strong> Our team reviews every request before any
              professional product information is released.
            </li>
          </ol>
          <p className={`${paragraph} mt-8`}>
            Requests are held pending until reviewed. Pending accounts never see professional-only content. See our{" "}
            <a className="font-semibold text-[#b92b26]" href="#">
              privacy notice
            </a>{" "}
            for how we handle your data.
          </p>
          <a className="mt-8 inline-flex text-body-md font-bold font-[raleway] text-[#b92b26]" href="/safety/side-effect">
            Reporting a side effect does not require an account -&gt;
          </a>
        </aside>
      </section>
      <SiteFooter />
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

function AuthField({ autoComplete, error, label, name, onBlur, onChange, placeholder, suffix, type, value }: AuthFieldProps) {
  return (
    <label className="block">
      <span className="mb-2 block text-body-sm font-inter font-medium text-[#b92b26]">{label}</span>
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
        {suffix ? <span className="absolute inset-y-0 right-2 grid place-items-center">{suffix}</span> : null}
      </div>
      {error ? <span className="mt-1 block text-caption font-medium text-[#b92b26]">{error}</span> : null}
    </label>
  );
}
