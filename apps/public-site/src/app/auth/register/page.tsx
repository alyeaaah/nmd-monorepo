"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Button, Form, Input, Typography } from "antd";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Controller, useForm } from "react-hook-form";
import { registerRequestSchema, type RegisterRequest } from "@repo/shared-schema/v1/auth";
import { AuthApiHooks } from "@/hooks/auth";
import { AuthShell } from "../../(auth)/AuthShell";
import { getAuthErrorMessage } from "../../(auth)/authErrors";
import { clientEnv } from "@/config/env";

const { Text } = Typography;

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    control,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<RegisterRequest>({
    resolver: zodResolver(registerRequestSchema),
    defaultValues: {
      name: "",
      email: "",
      password: ""
    }
  });

  const {
    mutateAsync: register,
    isError: registerIsError,
    error: registerError,
    isPending: registerIsPending,
  } = AuthApiHooks.useRegister();
  const next = searchParams.get("next") ?? "/";

  const onSubmit = async (values: RegisterRequest) => {
    await register(values);
    reset();
    router.replace(next.startsWith("/") ? next : "/login");
  };

  return (
    <AuthShell title="Register" subtitle="Create your account.">
      <Form layout="vertical" requiredMark={false} onFinish={handleSubmit(onSubmit)}>
        {registerIsError ? (
          <Alert type="error" showIcon message={getAuthErrorMessage(registerError)} />
        ) : null}

        <Controller
          name="name"
          control={control}
          render={({ field }) => (
            <Form.Item
              label="Name"
              validateStatus={errors.name ? "error" : ""}
              help={errors.name?.message}
            >
              <Input {...field} autoComplete="name" size="large" />
            </Form.Item>
          )}
        />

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
              <Input.Password {...field} autoComplete="new-password" size="large" />
            </Form.Item>
          )}
        />

        <Button type="primary" htmlType="submit" size="large" block loading={registerIsPending || isSubmitting}>
          Register
        </Button>
      </Form>
      <Text type="secondary">
        Already have an account? <Link href="/auth/login">Sign in</Link>
      </Text>
    </AuthShell>
  );
}
