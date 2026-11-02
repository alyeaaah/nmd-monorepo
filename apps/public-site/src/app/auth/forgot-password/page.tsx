"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Form, Input, Typography } from "antd";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
import { forgotPasswordRequestSchema, type ForgotPasswordRequest } from "@repo/shared-schema/v1/auth";
import { Button } from "@/components/Button";
import { AuthShell } from "../../(auth)/AuthShell";
import { getAuthErrorMessage } from "../../(auth)/authErrors";
import { AuthApiHooks } from "@/hooks/auth";

const { Paragraph, Text } = Typography;

export default function ForgotPasswordPage() {
  const {
    control,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<ForgotPasswordRequest>({
    resolver: zodResolver(forgotPasswordRequestSchema),
    defaultValues: {
      email: ""
    }
  });

  const {
    mutateAsync: forgotPassword,
    isError: forgotPasswordIsError,
    error: forgotPasswordError,
    isPending: forgotPasswordIsPending,
    data: forgotPasswordData,
    isSuccess: forgotPasswordIsSuccess,
  } = AuthApiHooks.useForgotPassword();

  const onSubmit = async (values: ForgotPasswordRequest) => {
    await forgotPassword(values);
    reset();
  };

  return (
    <AuthShell title="Forgot password" subtitle="Request a password reset link.">
      <Form layout="vertical" requiredMark={false} onFinish={handleSubmit(onSubmit)}>
        {forgotPasswordIsError ? (
          <Alert type="error" showIcon message={getAuthErrorMessage(forgotPasswordError)} />
        ) : null}
        {forgotPasswordIsSuccess && forgotPasswordData ? (
          <Alert
            type="success"
            showIcon
            message={forgotPasswordData.data.message}
            description={
              forgotPasswordData.data.resetToken ? (
                <Paragraph copyable className="mt-2 mb-0 max-w-full break-all">
                  {forgotPasswordData.data.resetToken}
                </Paragraph>
              ) : undefined
            }
          />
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

        <Button
          className="w-full"
          disabled={forgotPasswordIsPending || isSubmitting}
          size="lg"
          type="submit"
        >
          {forgotPasswordIsPending || isSubmitting ? "Sending..." : "Request Reset Password"}
        </Button>
      </Form>
      <Text type="secondary">
        Remembered it? <Link href="/auth/login">Sign in</Link>
      </Text>
    </AuthShell>
  );
}
