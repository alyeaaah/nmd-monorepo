"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Button, Form, Input, Typography } from "antd";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Controller, useForm } from "react-hook-form";
import { loginRequestSchema, type LoginRequest } from "@repo/shared-schema/v1/auth";
import { AuthApiHooks } from "@/hooks/auth";
import { AuthShell } from "../../(auth)/AuthShell";
import { getAuthErrorMessage } from "../../(auth)/authErrors";
import { clientEnv } from "@/config/env";
import { setCookie, setSessionToken } from "@repo/ui";

const { Text } = Typography;

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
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
  const next = searchParams.get("next") ?? "/";

  const onSubmit = async (values: LoginRequest) => {
    await login(values).then((res) => {
      // store token to auth setSessionToken and setCookie
      // Example:
      setSessionToken(res.data.token);
      setCookie("auth_user", JSON.stringify(res.data.user));
      reset();
      router.replace(next.startsWith("/") ? (next.includes("dashboard/") ? clientEnv.DASHBOARD_URL + next : clientEnv.DASHBOARD_URL + '/dashboard' + next) : clientEnv.DASHBOARD_URL);
    }).catch((error) => {
      console.error("Login failed:", error);
    });
  };

  return (
    <AuthShell title="Sign in" subtitle="Welcome back.">
      <Form layout="vertical" requiredMark={false} onFinish={handleSubmit(onSubmit)}>
        {loginIsError ? (
          <Alert type="error" showIcon message={getAuthErrorMessage(loginError)} />
        ) : null}

        <Controller
          name="email"
          control={control}
          render={({ field }) => (
            <Form.Item
              label="Email"
              validateStatus={errors.email ? "error" : ""}
              help={errors.email?.message}
            >
              <Input {...field} autoComplete="email" size="large" />
            </Form.Item>
          )}
        />

        <Controller
          name="password"
          control={control}
          render={({ field }) => (
            <Form.Item
              label="Password"
              validateStatus={errors.password ? "error" : ""}
              help={errors.password?.message}
            >
              <Input.Password {...field} autoComplete="current-password" size="large" />
            </Form.Item>
          )}
        />

        <div className="-mt-1.5 flex justify-end">
          <Link href="/auth/forgot-password">Forgot password?</Link>
        </div>
        <Button type="primary" htmlType="submit" size="large" block loading={loginIsPending || isSubmitting}>
          Sign in
        </Button>
      </Form>
      <Text type="secondary">
        No account yet? <Link href="/auth/register">Register</Link>
      </Text>
    </AuthShell>
  );
}
