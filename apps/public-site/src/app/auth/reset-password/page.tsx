"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircleFilled } from "@ant-design/icons";
import { Alert, Form, Input, Typography } from "antd";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Controller, useForm } from "react-hook-form";
import { resetPasswordRequestSchema } from "@repo/shared-schema/v1/auth";
import { z } from "zod";
import { AuthShell } from "../../(auth)/AuthShell";
import { getAuthErrorMessage } from "../../(auth)/authErrors";
import { AuthApiHooks } from "@/hooks/auth";
import { Button } from "@/components/Button";

const { Text } = Typography;
const formSchema = resetPasswordRequestSchema
  .omit({ token: true })
  .extend({ confirmPassword: z.string().min(1, "Please repeat your new password") })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match.",
  });

type FormValues = z.infer<typeof formSchema>;

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordContent />
    </Suspense>
  );
}

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const email = searchParams.get("email") ?? "";
  const resetPassword = AuthApiHooks.useResetPassword();
  const {
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting, isValid },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { password: "", confirmPassword: "" },
    mode: "onChange",
  });
  const password = watch("password");
  const confirmPassword = watch("confirmPassword");
  const hasMinimumLength = password.length >= 8;
  const hasRequiredCharacters =
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password);
  const passwordsDoNotMatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  const onSubmit = async (values: FormValues) => {
    await resetPassword.mutateAsync({ token, password: values.password });
  };

  return (
    <AuthShell
      title="Set New Password"
      subtitle="Please create a new password to log in to your account."
    >
      {!token ? <Alert type="error" showIcon message="This reset link is invalid." /> : null}
      {resetPassword.isError ? (
        <Alert type="error" showIcon message={getAuthErrorMessage(resetPassword.error)} />
      ) : null}
      {passwordsDoNotMatch ? (
        <Alert type="error" showIcon message="Passwords don't match." />
      ) : null}
      {resetPassword.isSuccess ? (
        <div className="grid gap-4">
          <Alert type="success" showIcon message={resetPassword.data.data.message} />
          <Button className="w-full" href="/auth/login" size="lg">
            Continue to Sign In
          </Button>
        </div>
      ) : (
        <Form layout="vertical" requiredMark={false} onFinish={handleSubmit(onSubmit)}>
          <Form.Item label="Email">
            <Input
              disabled
              size="large"
              value={email || "Account email"}
              className="[&.ant-input-disabled]:!bg-[#f1f3f5] [&.ant-input-disabled]:!text-[#4f5969]"
            />
          </Form.Item>
          <Controller
            name="password"
            control={control}
            render={({ field }) => (
              <Form.Item
                label={<span>New Password <span className="text-[#b62924]">*</span></span>}
                validateStatus={errors.password && password ? "error" : ""}
              >
                <Input.Password
                  {...field}
                  autoComplete="new-password"
                  size="large"
                />
              </Form.Item>
            )}
          />
          <Controller
            name="confirmPassword"
            control={control}
            render={({ field }) => (
              <Form.Item
                label={<span>Repeat New Password <span className="text-[#b62924]">*</span></span>}
                validateStatus={passwordsDoNotMatch ? "error" : ""}
              >
                <Input.Password
                  {...field}
                  autoComplete="new-password"
                  size="large"
                />
              </Form.Item>
            )}
          />

          <div className="grid gap-2 text-xs leading-5">
            <Text className={hasMinimumLength ? "!text-[#18864b]" : "!text-[#667085]"}>
              <CheckCircleFilled className="mr-2" />
              The password must contain 8 characters.
            </Text>
            <Text className={hasRequiredCharacters ? "!text-[#18864b]" : "!text-[#667085]"}>
              <CheckCircleFilled className="mr-2 align-top leading-5" />
              A combination of uppercase letters, lowercase letters, numbers, and special characters.
            </Text>
          </div>

          <Button
            className="w-full !h-11 !font-semibold"
            disabled={!token || !isValid || resetPassword.isPending || isSubmitting}
            size="lg"
            type="submit"
          >
            {resetPassword.isPending || isSubmitting ? "Resetting..." : "Reset Password"}
          </Button>
        </Form>
      )}
    </AuthShell>
  );
}
